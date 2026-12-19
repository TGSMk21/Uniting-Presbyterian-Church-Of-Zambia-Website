"""Giving through the app (docs/design/GIVING.md): the app starts a gift and
follows it, and Lipila reports the result by webhook."""
import json
import logging

from django.conf import settings
from django.db import IntegrityError, transaction
from django.http import Http404, JsonResponse
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from church_erp.api.throttling import ClientAddressMixin, PublicReadThrottle
from church_erp.content.models import Project
from church_erp.core.models import Branch

from . import giving, lipila, payouts, webhooks
from .models import GivingRecord as Gift, LipilaWebhookEvent

logger = logging.getLogger(__name__)

GIVING_TYPES = ("tithe", "offering", "project")

MESSAGES = {
    Gift.PENDING: "Check your phone and enter your Mobile Money PIN.",
    Gift.RECEIVED: "Thank you. Your gift has been received.",
    Gift.FAILED: "The payment didn't go through. No money was taken.",
    Gift.NO_ANSWER: "We haven't heard back about this payment. If money was taken, it will show here once confirmed.",
    Gift.HELD: "Your payment arrived and is being checked by the church's treasurer.",
    Gift.VOID: "This gift was cancelled.",
}


class GivingStartThrottle(ClientAddressMixin, SimpleRateThrottle):
    """How many gifts one device may start, on top of the per-number limit."""

    scope = "giving_start"

    def get_cache_key(self, request, view):
        if request.method != "POST":
            return None
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def money(value):
    return f"{value:.2f}"


def gift_payload(gift):
    return {
        "token": gift.receipt_token,
        "reference": gift.reference_number,
        "status": gift.status,
        "message": MESSAGES.get(gift.status, ""),
        "reason": gift.gateway_message if gift.status == Gift.FAILED else "",
        "amount": money(gift.amount),
        "fee": money(gift.fee),
        "total": money(gift.total_charged or gift.amount),
        "currency": gift.currency,
        "giving_type": gift.giving_type,
        "project": gift.project.title if gift.project_id else None,
        "branch": {"slug": gift.branch.slug, "name": gift.branch.name},
        "network": gift.network,
        "transaction_id": gift.external_id,
        "created_at": gift.created_at,
        "received_at": gift.received_at,
    }


def open_for_giving():
    return lipila.is_configured()


class AppGivingView(APIView):
    """GET: whether giving is open, the limits, a branch's projects and, with
    ?amount=, the fee and total. POST: start a gift."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicReadThrottle, GivingStartThrottle]

    def get(self, request):
        body = {
            "open": open_for_giving(),
            "min": money(giving.MIN_AMOUNT),
            "max": money(giving.MAX_AMOUNT),
            "currency": "ZMW",
        }
        slug = request.query_params.get("branch", "").strip()
        if slug:
            branch = Branch.objects.filter(slug=slug, is_active=True).first()
            if branch is None:
                return Response({"error": "Your branch isn't taking gifts through the app. Choose your branch again in Settings, or give at church."}, status=404)
            body["projects"] = [
                {"id": project.pk, "title": project.title}
                for project in Project.objects.filter(branch=branch, status="ONGOING").order_by("title")
            ]
        if "amount" in request.query_params:
            try:
                amount = giving.parse_amount(request.query_params["amount"])
            except giving.GiftError as error:
                return Response({"error": error.message}, status=400)
            fee, total = giving.fee_for(amount)
            body.update(amount=money(amount), fee=money(fee), total=money(total))
        return Response(body)

    def post(self, request):
        if not open_for_giving():
            return Response({"error": "Giving through the app isn't open yet."}, status=503)
        data = request.data if isinstance(request.data, dict) else {}
        try:
            fields = self.read(data)
            gift, created = giving.start_gift(**fields)
        except giving.GiftError as error:
            return Response({"error": error.message, **error.extra}, status=error.status)

        if gift.status == Gift.PENDING and gift.collection_sent_at is None:
            gift = giving.send_collection(gift, callback_url=self.callback_url(request))
        return Response(gift_payload(gift), status=201 if created else 200)

    @staticmethod
    def read(data):
        branch = Branch.objects.filter(slug=str(data.get("branch", "")).strip(), is_active=True).first()
        if branch is None:
            raise giving.GiftError("Choose your branch.")
        giving_type = data.get("giving_type")
        if giving_type not in GIVING_TYPES:
            raise giving.GiftError("Choose tithe, offering or a project.")
        project = None
        if giving_type == "project":
            project = Project.objects.filter(
                pk=data.get("project") if str(data.get("project", "")).isdigit() else None,
                branch=branch, status="ONGOING",
            ).first()
            if project is None:
                raise giving.GiftError("Choose one of the branch's projects.")
        phone = giving.normalise_phone(data.get("phone"))
        if not phone:
            raise giving.GiftError("Enter a Zambian Mobile Money number, such as 0971234567.")
        name = data.get("name") or ""
        if not isinstance(name, str):
            raise giving.GiftError("Enter your name as text, or leave it empty.")
        return {
            "branch": branch,
            "giving_type": giving_type,
            "project": project,
            "amount": giving.parse_amount(data.get("amount")),
            "phone": phone,
            "client_key": str(data.get("key") or ""),
            "name": name.strip(),
            "give_again": data.get("give_again") is True,
        }

    @staticmethod
    def callback_url(request):
        return settings.LIPILA_CALLBACK_URL or request.build_absolute_uri(reverse("lipila-webhook"))


class AppGiftView(APIView):
    """The app follows its own gift with the unguessable token it was given."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicReadThrottle]

    def get(self, request, token):
        gift = Gift.objects.select_related("branch", "project").filter(source="app", receipt_token=token).first()
        if gift is None:
            return Response({"error": "This gift couldn't be found. If money was taken from your phone, show the Mobile Money message to your branch's treasurer."}, status=404)
        now = timezone.now()
        # If the webhook is slow, ask Lipila directly, at most every few seconds.
        if (
            gift.status == Gift.PENDING
            and gift.collection_sent_at is not None
            and gift.created_at <= now - giving.RECHECK_EVERY
            and (gift.status_checked_at is None or gift.status_checked_at <= now - giving.RECHECK_EVERY)
        ):
            gift = giving.check_gift(gift, now) or gift
        return Response(gift_payload(gift))


class AppGiftCancelView(APIView):
    """The app cancels a pending gift using the unguessable token it was given."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicReadThrottle]

    def post(self, request, token):
        gift = Gift.objects.select_related("branch", "project").filter(source="app", receipt_token=token).first()
        if gift is None:
            return Response({"error": "This gift couldn't be found. If money was taken from your phone, show the Mobile Money message to your branch's treasurer."}, status=404)
        gift = giving.cancel_gift(gift)
        return Response(gift_payload(gift))


@csrf_exempt
@require_POST
def lipila_webhook(request):
    """Lipila's report that a payment succeeded or failed."""
    secret = settings.LIPILA_WEBHOOK_SECRET
    if not secret:
        raise Http404
    body = request.body
    webhook_id = request.headers.get("webhook-id", "")
    signed = webhooks.verify(
        secret,
        webhook_id=webhook_id,
        timestamp=request.headers.get("webhook-timestamp", ""),
        signatures=request.headers.get("webhook-signature", ""),
        body=body,
    )
    if not signed:
        logger.warning("A Lipila webhook was refused: the signature or time was wrong")
        return JsonResponse({"error": "Signature not accepted"}, status=401)
    try:
        data = json.loads(body)
    except ValueError:
        return JsonResponse({"error": "The body is not JSON"}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "The body is not a JSON object"}, status=400)

    reference = str(data.get("referenceId") or "")[:100]
    try:
        with transaction.atomic():
            LipilaWebhookEvent.objects.create(
                webhook_id=webhook_id[:100],
                reference=reference,
                status=str(data.get("status") or "")[:30],
                payload=data,
            )
            if reference.startswith(("UPCZ-PO-", "UPCZ-PV-")):
                payouts.apply_result(reference, data)
            elif reference:
                giving.apply_result(reference, data)
    except IntegrityError:
        # Seen before: Lipila sent it again. Acknowledge and change nothing.
        return JsonResponse({"ok": True, "repeat": True})
    return JsonResponse({"ok": True})
