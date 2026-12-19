"""The dashboard's Giving section (docs/design/GIVING.md, "The staff dashboard").

Who sees giving: each branch's finance admin sees their own branch only, and
superusers see every branch. Nobody else, including presbytery and synod
office-holders and the branch's own content editors and branch admins.

Gifts given through the app are Lipila's records: staff can add notes, and
only a superuser can void one or release one held for checking. Hand-entered
cash and bank giving can be added, corrected and voided by the treasurer.
Every change goes into the change history.
"""
import secrets
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Count, DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncMonth
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from church_erp.accounts import two_factor
from church_erp.accounts.auth_views import IsStaff
from church_erp.content.models import Project
from church_erp.content.staff_export import EXPORT_LIMIT, csv_response, export_filename
from church_erp.core.changes import IsSuperuser, record
from church_erp.core.models import Branch
from church_erp.workspace.models import Notification

from . import lipila
from .models import BranchWallet, GivingRecord as Gift, GivingSettings, Payout
from .payouts import apply_result as apply_payout_result, tell

ZERO = Value(Decimal("0"), output_field=DecimalField(max_digits=14, decimal_places=2))
DAY = Coalesce("received_at", "created_at")
COUNTED = [Gift.RECEIVED]


def sees_giving(user, branch=None):
    """Whether `user` may see giving at all, or `branch`'s giving."""
    if not (user and user.is_authenticated and user.is_staff):
        return False
    if user.is_superuser:
        return True
    return user.role == "finance_admin" and user.branch_id is not None and (branch is None or user.branch_id == branch.pk)


def masked(number):
    """A payer's number with the middle hidden: 26097•••4567."""
    number = number or ""
    return f"{number[:5]}•••{number[-4:]}" if len(number) >= 10 else number


APP_NEEDED = ("Giving changes need a code from the authenticator app. Set it up on the "
              "Two-step login page, then try again.")


def require_code(user, code):
    # Money needs a fresh code from the authenticator app; codes by email and passkeys
    # are for signing in (T37).
    if not two_factor.has_app(user):
        raise PermissionDenied(APP_NEEDED)
    if two_factor.must_wait(user, code or ""):
        raise ValidationError({"code": [two_factor.WAIT_MESSAGE]})
    if not two_factor.verify_code(user, code or ""):
        raise ValidationError({"code": ["That code isn't right."]})


class SeesGiving(BasePermission):
    message = "Giving is for each branch's finance admin and superusers."

    def has_permission(self, request, view):
        return sees_giving(request.user)


class BranchGivingMixin:
    """The branch named in the address, if this person may see its giving."""
    permission_classes = [IsStaff, SeesGiving]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.branch = get_object_or_404(Branch, slug=kwargs["scope"], is_active=True)
        if not sees_giving(request.user, self.branch):
            raise PermissionDenied("You can't see this branch's giving.")


# --- Gifts -----------------------------------------------------------------

class GiftSerializer(serializers.ModelSerializer):
    received_on = serializers.SerializerMethodField()
    project_title = serializers.CharField(source="project.title", read_only=True, default=None)
    payer_number = serializers.SerializerMethodField()
    payout_reference = serializers.CharField(source="payout.reference", read_only=True, default=None)
    recorded_by_name = serializers.SerializerMethodField()
    reference_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    date = serializers.DateField(write_only=True, required=False, help_text="The day the money was received")

    class Meta:
        model = Gift
        fields = [
            "id", "received_on", "date", "giving_type", "project", "project_title", "amount", "fee", "total_charged",
            "currency", "payment_method", "source", "status", "member_name", "payer_number", "reference_number",
            "network", "external_id", "payout_reference", "notes", "hold_reason", "void_reason", "gateway_message",
            "recorded_by_name", "created_at",
        ]
        read_only_fields = [
            "fee", "total_charged", "currency", "source", "status", "network", "external_id", "hold_reason",
            "void_reason", "gateway_message", "created_at",
        ]

    def get_received_on(self, gift):
        moment = gift.received_at or gift.created_at
        return timezone.localtime(moment).date() if moment else None

    def get_payer_number(self, gift):
        return masked(gift.member_phone)

    def get_recorded_by_name(self, gift):
        person = gift.recorded_by
        return (person.get_full_name() or person.username) if person else "The app"

    def validate(self, attrs):
        gift = self.instance
        if gift is not None and gift.source == "app":
            if set(attrs) - {"notes"}:
                raise ValidationError("A gift given through the app can only have notes added.")
            return attrs
        branch = self.context["branch"]
        if gift is not None and gift.status == Gift.VOID:
            raise ValidationError("A voided record can't be changed.")
        method = attrs.get("payment_method", getattr(gift, "payment_method", None))
        if method not in ("cash", "bank"):
            raise ValidationError({"payment_method": ["Hand-entered giving is cash or a bank transfer."]})
        amount = attrs.get("amount", getattr(gift, "amount", None))
        if amount is None or amount <= 0 or amount > Decimal("10000000"):
            raise ValidationError({"amount": ["Enter an amount above K0."]})
        giving_type = attrs.get("giving_type", getattr(gift, "giving_type", None))
        project = attrs.get("project", getattr(gift, "project", None))
        if giving_type == "project":
            if project is None or project.branch_id != branch.pk:
                raise ValidationError({"project": ["Choose one of this branch's projects."]})
        elif "giving_type" in attrs:
            attrs["project"] = None
        day = attrs.get("date")
        if day is not None and day > timezone.localdate():
            raise ValidationError({"date": ["The date can't be in the future."]})
        reference = (attrs.get("reference_number") or "").strip()
        if "reference_number" in attrs:
            if reference and Gift.objects.filter(reference_number=reference).exclude(pk=getattr(gift, "pk", None)).exists():
                raise ValidationError({"reference_number": ["Another record already has this reference."]})
            if not reference:
                attrs.pop("reference_number")
            else:
                attrs["reference_number"] = reference
        return attrs


def noon(day):
    """A hand-entered gift's day, stored as midday so time zones never move it to another day."""
    return timezone.make_aware(datetime.combine(day, time(12)))


def gift_rows(branch):
    return Gift.objects.filter(branch=branch).select_related("project", "payout", "recorded_by").annotate(day=DAY)


def filtered(queryset, params):
    """The dashboard's filters: from, to, type, source, status and q."""
    for name, lookup in (("from", "day__date__gte"), ("to", "day__date__lte")):
        value = params.get(name, "")
        if value:
            try:
                queryset = queryset.filter(**{lookup: date.fromisoformat(value)})
            except ValueError:
                raise ValidationError({name: ["Use a date such as 2026-12-31."]})
    for name, field, allowed in (
        ("type", "giving_type", {"tithe", "offering", "project"}),
        ("source", "source", {"app", "staff"}),
        ("status", "status", {choice for choice, _ in Gift.STATUS_CHOICES}),
    ):
        value = params.get(name, "")
        if value:
            if value not in allowed:
                raise ValidationError({name: ["Not one of the choices."]})
            queryset = queryset.filter(**{field: value})
    text = params.get("q", "").strip()[:100]
    if text:
        queryset = queryset.filter(Q(member_name__icontains=text) | Q(reference_number__icontains=text) | Q(notes__icontains=text))
    return queryset.order_by("-day", "-pk")


def totals(queryset):
    """Received money in `queryset`, by kind of giving and by where it came from."""
    counted = queryset.filter(status__in=COUNTED)
    sums = counted.aggregate(
        total=Coalesce(Sum("amount"), ZERO),
        tithe=Coalesce(Sum("amount", filter=Q(giving_type="tithe")), ZERO),
        offering=Coalesce(Sum("amount", filter=Q(giving_type="offering")), ZERO),
        project=Coalesce(Sum("amount", filter=Q(giving_type="project")), ZERO),
        app=Coalesce(Sum("amount", filter=Q(source="app")), ZERO),
        hand_entered=Coalesce(Sum("amount", filter=Q(source="staff")), ZERO),
        count=Count("pk"),
    )
    return {name: (f"{value:.2f}" if isinstance(value, Decimal) else value) for name, value in sums.items()}


def wallet_brief(wallet):
    if wallet is None:
        return None
    now = timezone.now()
    if wallet.payouts_paused:
        state = "Payouts paused"
    elif wallet.verified_at is None:
        state = "Waiting for the K1 check"
    elif wallet.usable_from > now:
        state = f"Payouts start {timezone.localtime(wallet.usable_from):%d %b %Y %H:%M}"
    else:
        state = "In use"
    return {
        "network": wallet.get_network_display(), "number": wallet.number, "name_on_wallet": wallet.name_on_wallet,
        "daily_limit": f"{wallet.daily_limit:.2f}", "status": state,
    }


class StaffGiftViewSet(BranchGivingMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                       mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """One branch's gifts. Never deleted: a wrong record is voided with a reason."""
    serializer_class = GiftSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]
    filter_backends = []  # The filters are the dashboard's own (filtered()).

    def get_queryset(self):
        rows = gift_rows(self.branch)
        return filtered(rows, self.request.query_params) if self.action in ("list", "export") else rows

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "branch": getattr(self, "branch", None)}

    def perform_create(self, serializer):
        data = serializer.validated_data
        day = data.pop("date", None)
        received = timezone.now()
        if day is not None and day != timezone.localdate():
            received = noon(day)
        gift = serializer.save(
            branch=self.branch, recorded_by=self.request.user, source="staff", status=Gift.RECEIVED,
            received_at=received, reference_number=data.get("reference_number") or f"UPCZ-H-{secrets.token_hex(5).upper()}",
        )
        record(self.request.user, "giving", "added", branch=self.branch,
               target=f"{gift.get_giving_type_display()} K{gift.amount}", target_id=gift.pk)

    def perform_update(self, serializer):
        before = {name: getattr(serializer.instance, name) for name in serializer.validated_data}
        data = serializer.validated_data
        day = data.pop("date", None)
        extra = {}
        if day is not None:
            extra["received_at"] = noon(day)
        gift = serializer.save(**extra)
        changes = sorted(name for name, value in before.items() if getattr(gift, name) != value)
        if day is not None:
            changes.append("date")
        if changes:
            record(self.request.user, "giving", "changed", branch=self.branch,
                   target=f"{gift.get_giving_type_display()} K{gift.amount}", target_id=gift.pk, changes=changes)

    @action(detail=True, methods=["post"])
    def void(self, request, *args, **kwargs):
        reason = str(request.data.get("reason", "")).strip()[:300]
        if not reason:
            raise ValidationError({"reason": ["Say why this record is being voided."]})
        with transaction.atomic():
            gift = get_object_or_404(Gift.objects.select_for_update(), pk=self.get_object().pk)
            if gift.source == "app":
                if not request.user.is_superuser:
                    raise PermissionDenied("Only a superuser can void a gift given through the app.")
                if gift.payout_id is not None and gift.payout.status != Payout.FAILED:
                    raise ValidationError("This gift has already been paid out to the branch.")
                require_code(request.user, request.data.get("code"))
            if gift.status == Gift.VOID:
                raise ValidationError("This record is already voided.")
            gift.status, gift.void_reason = Gift.VOID, reason
            gift.save(update_fields=["status", "void_reason"])
        record(request.user, "giving", "voided", branch=self.branch,
               target=f"{gift.get_giving_type_display()} K{gift.amount}", target_id=gift.pk, changes=["status"])
        return Response(self.get_serializer(gift).data)

    @action(detail=True, methods=["post"])
    def release(self, request, *args, **kwargs):
        """A superuser, having checked Lipila's dashboard, counts a held gift as received."""
        if not request.user.is_superuser:
            raise PermissionDenied("Only a superuser can release a held gift.")
        note = str(request.data.get("note", "")).strip()[:300]
        if not note:
            raise ValidationError({"note": ["Say what you checked."]})
        require_code(request.user, request.data.get("code"))
        with transaction.atomic():
            gift = get_object_or_404(Gift.objects.select_for_update(), pk=self.get_object().pk)
            if gift.status != Gift.HELD:
                raise ValidationError("Only a gift held for checking can be released.")
            gift.status = Gift.RECEIVED
            gift.notes = (gift.notes + "\n" if gift.notes else "") + f"Released: {note}"
            gift.save(update_fields=["status", "notes"])
        record(request.user, "giving", "released", branch=self.branch,
               target=f"{gift.get_giving_type_display()} K{gift.amount}", target_id=gift.pk, changes=["status"])
        return Response(self.get_serializer(gift).data)

    @action(detail=False)
    def export(self, request, *args, **kwargs):
        rows = self.get_serializer(self.filter_queryset(self.get_queryset())[:EXPORT_LIMIT], many=True).data
        fields = {name: field for name, field in self.get_serializer().fields.items() if not field.write_only}
        return csv_response(rows, fields, export_filename(self.branch, "giving"))

    @action(detail=False)
    def summary(self, request, *args, **kwargs):
        today = timezone.localdate()
        try:
            year = int(request.query_params.get("year", today.year))
        except ValueError:
            raise ValidationError({"year": ["Use a year such as 2026."]})
        rows = Gift.objects.filter(branch=self.branch).annotate(day=DAY)
        week_start = today - timedelta(days=today.weekday())
        months = (
            rows.filter(status__in=COUNTED, day__year=year)
            .annotate(month=TruncMonth("day")).values("month")
            .annotate(
                total=Coalesce(Sum("amount"), ZERO),
                tithe=Coalesce(Sum("amount", filter=Q(giving_type="tithe")), ZERO),
                offering=Coalesce(Sum("amount", filter=Q(giving_type="offering")), ZERO),
                project=Coalesce(Sum("amount", filter=Q(giving_type="project")), ZERO),
            ).order_by("month")
        )
        app = Gift.objects.filter(branch=self.branch, source="app")
        waiting = app.filter(status=Gift.RECEIVED, payout__isnull=True).aggregate(t=Coalesce(Sum("amount"), ZERO))["t"]
        held = app.filter(status=Gift.HELD).aggregate(n=Count("pk"), t=Coalesce(Sum("amount"), ZERO))
        projects = (
            Project.objects.filter(branch=self.branch, status="ONGOING")
            .annotate(given=Coalesce(Sum("gifts__amount", filter=Q(gifts__status__in=COUNTED)), ZERO))
            .order_by("title")
        )
        return Response({
            "branch": {"slug": self.branch.slug, "name": self.branch.name},
            "today": today,
            "year": year,
            "totals": {
                "week": totals(rows.filter(day__date__gte=week_start)),
                "month": totals(rows.filter(day__year=today.year, day__month=today.month)),
                "year": totals(rows.filter(day__year=year)),
            },
            "months": [
                {"month": f"{row['month']:%Y-%m}", **{k: f"{row[k]:.2f}" for k in ("total", "tithe", "offering", "project")}}
                for row in months
            ],
            "waiting_payout": f"{waiting:.2f}",
            "held": {"count": held["n"], "amount": f"{held['t']:.2f}"},
            "pending": app.filter(status=Gift.PENDING).count(),
            "wallet": wallet_brief(BranchWallet.objects.filter(branch=self.branch).first()),
            "projects": [{"id": p.pk, "title": p.title, "given": f"{p.given:.2f}"} for p in projects],
        })


# --- Payouts ---------------------------------------------------------------

class PayoutSerializer(serializers.ModelSerializer):
    gift_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Payout
        fields = [
            "id", "reference", "kind", "for_date", "account_number", "gifts_total", "fee", "amount", "status",
            "gateway_message", "external_id", "hold_reason", "created_at", "sent_at", "paid_at", "gift_count",
        ]
        read_only_fields = fields


class StaffPayoutViewSet(BranchGivingMixin, viewsets.ReadOnlyModelViewSet):
    """One branch's payouts, newest first."""
    serializer_class = PayoutSerializer
    filter_backends = []

    def get_queryset(self):
        return Payout.objects.filter(branch=self.branch).annotate(gift_count=Count("gifts")).order_by("-for_date", "-pk")

    @action(detail=True, methods=["post"])
    def settle(self, request, *args, **kwargs):
        """A superuser settles a held payout after checking Lipila's dashboard:
        paid (the branch got it) or failed (its gifts wait for the next payout)."""
        if not request.user.is_superuser:
            raise PermissionDenied("Only a superuser can settle a held payout.")
        outcome = request.data.get("outcome")
        note = str(request.data.get("note", "")).strip()[:300]
        if outcome not in ("paid", "failed"):
            raise ValidationError({"outcome": ["Choose paid or failed."]})
        if not note:
            raise ValidationError({"note": ["Say what you checked."]})
        require_code(request.user, request.data.get("code"))
        with transaction.atomic():
            payout = get_object_or_404(Payout.objects.select_for_update(), pk=self.get_object().pk)
            if payout.status != Payout.HELD:
                raise ValidationError("Only a held payout can be settled.")
            # Back to "sent" for a moment, so the usual rules apply exactly once.
            payout.status = Payout.SENT
            payout.save(update_fields=["status"])
            apply_payout_result(payout.reference, {
                "status": "Successful" if outcome == "paid" else "Failed",
                "message": f"Settled by {request.user.get_username()}: {note}",
            })
            payout.refresh_from_db()
            payout.hold_reason = f"{payout.hold_reason} Settled as {outcome}: {note}".strip()[:300]
            payout.save(update_fields=["hold_reason"])
        record(request.user, "giving", "settled", branch=self.branch, target=payout.reference,
               target_id=payout.pk, changes=["status"])
        return Response(PayoutSerializer(self.get_queryset().get(pk=payout.pk)).data)


# --- Notices and the church-wide view -------------------------------------

def notices_for(user, limit=10):
    rows = Notification.objects.filter(person=user, kind="giving")[:limit]
    return [{"id": n.pk, "text": n.text, "created_at": n.created_at, "read": n.read_at is not None} for n in rows]


class StaffGivingNoticesView(APIView):
    """This person's giving notices. Finance admins don't have the workspace's bell."""
    permission_classes = [IsStaff, SeesGiving]

    def get(self, request):
        return Response({
            "unread": Notification.objects.filter(person=request.user, kind="giving", read_at__isnull=True).count(),
            "results": notices_for(request.user, 30),
        })

    def post(self, request):
        Notification.objects.filter(person=request.user, kind="giving", read_at__isnull=True).update(read_at=timezone.now())
        return Response({"unread": 0})


class StaffGivingOverviewView(APIView):
    """Every branch at a glance, and the church-wide payout switch (superusers)."""
    permission_classes = [IsStaff, IsSuperuser]

    def get(self, request):
        today = timezone.localdate()
        month = Q(day__year=today.year, day__month=today.month)
        branches = []
        wallets = {w.branch_id: w for w in BranchWallet.objects.all()}
        for branch in Branch.objects.filter(is_active=True).order_by("name"):
            rows = Gift.objects.filter(branch=branch).annotate(day=DAY)
            app = rows.filter(source="app")
            branches.append({
                "slug": branch.slug, "name": branch.name,
                "month": totals(rows.filter(month))["total"],
                "waiting_payout": f"{app.filter(status=Gift.RECEIVED, payout__isnull=True).aggregate(t=Coalesce(Sum('amount'), ZERO))['t']:.2f}",
                "held": app.filter(status=Gift.HELD).count() + Payout.objects.filter(branch=branch, status=Payout.HELD).count(),
                "wallet": wallet_brief(wallets.get(branch.pk)),
            })
        switch = GivingSettings.current()
        return Response({
            "giving_open": lipila.is_configured(),
            "payouts_allowed_by_server": settings.GIVING_PAYOUTS_ENABLED,
            "payouts_on": switch.payouts_on,
            "switch_changed_at": switch.changed_at,
            "branches": branches,
            "notices": notices_for(request.user),
        })

    def post(self, request):
        """Turn payouts on or off. Off needs nothing more; on needs a fresh code."""
        on = request.data.get("payouts_on")
        if not isinstance(on, bool):
            raise ValidationError({"payouts_on": ["Send true or false."]})
        if on:
            require_code(request.user, request.data.get("code"))
        with transaction.atomic():
            switch = GivingSettings.objects.select_for_update().get(pk=GivingSettings.current().pk)
            if switch.payouts_on != on:
                switch.payouts_on, switch.changed_at, switch.changed_by = on, timezone.now(), request.user
                switch.save()
                record(request.user, "giving", "changed", target="Payouts switch", changes=["payouts_on"])
                tell(None, f"Payouts were turned {'on' if on else 'off'} by {request.user.get_username()}.")
        return self.get(request)
