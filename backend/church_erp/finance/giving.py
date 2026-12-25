"""Gifts given through the app: starting one, and applying Lipila's answers
(docs/design/GIVING.md, "How a gift works" and "Duplicates").

Every step is safe to repeat:
- a repeated request with the same app key returns the gift already started;
- a collection is sent to Lipila once only; with no clear answer we ask Lipila
  for the status of the same reference rather than send it again;
- the gift's row is locked while it changes, and a change already made is not
  made again;
- "no answer" only means we stopped waiting: Lipila's later success wins.
"""
import logging
import re
import secrets
from datetime import timedelta
from decimal import ROUND_UP, Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from . import lipila
from .models import GivingRecord as Gift

logger = logging.getLogger(__name__)

MIN_AMOUNT = Decimal("1")
MAX_AMOUNT = Decimal("10000")
REPEAT_WINDOW = timedelta(minutes=5)
STARTS_PER_NUMBER_PER_HOUR = 5
NO_ANSWER_AFTER = timedelta(minutes=30)
KEEP_CHECKING_FOR = timedelta(days=2)
CHECK_AFTER = timedelta(minutes=1)
RECHECK_EVERY = timedelta(seconds=15)

SUCCESS = "successful"
FAILURE = "failed"

PHONE = re.compile(r"^260[579]\d{8}$")
CLIENT_KEY = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


class GiftError(Exception):
    def __init__(self, message, status=400, **extra):
        super().__init__(message)
        self.message = message
        self.status = status
        self.extra = extra


def normalise_phone(raw):
    """A Zambian Mobile Money number as Lipila wants it (260 and 9 digits), or ''."""
    digits = re.sub(r"[\s()+-]", "", str(raw or ""))
    if not digits.isdigit():
        return ""
    if digits.startswith("0") and len(digits) == 10:
        digits = "260" + digits[1:]
    elif len(digits) == 9:
        digits = "260" + digits
    return digits if PHONE.match(digits) else ""


def fee_for(amount):
    """The fee added to a gift, rounded up to the ngwee, and the total to collect."""
    rate = Decimal(str(settings.LIPILA_COLLECTION_FEE_RATE))
    fee = (amount * rate).quantize(Decimal("0.01"), rounding=ROUND_UP)
    return fee, amount + fee


def parse_amount(raw):
    try:
        amount = Decimal(str(raw)).quantize(Decimal("0.01"))
    except Exception:
        raise GiftError("Enter the amount in kwacha, such as 100 or 50.50.")
    if not amount.is_finite() or amount < MIN_AMOUNT or amount > MAX_AMOUNT:
        raise GiftError(f"Gifts can be from K{MIN_AMOUNT:,.0f} to K{MAX_AMOUNT:,.0f}.")
    if Decimal(str(raw)) != amount:
        raise GiftError("Use no more than two decimal places.")
    return amount


def new_reference():
    return f"UPCZ-G-{secrets.token_hex(6).upper()}"


def start_gift(*, branch, giving_type, amount, phone, client_key, name="", project=None, give_again=False):
    """Save a pending gift, or return the one this app key already started.

    Returns (gift, created). Raises GiftError when the request can't be accepted.
    The collection itself is sent separately (send_collection), outside any
    database transaction.
    """
    if not CLIENT_KEY.match(client_key or ""):
        raise GiftError("The app sent no key for this gift. Update the app and try again.")

    existing = Gift.objects.filter(client_key=client_key).first()
    if existing is not None:
        if (existing.branch_id, existing.amount, existing.member_phone) != (branch.pk, amount, phone):
            raise GiftError("This gift was already started with different details.", status=409)
        return existing, False

    now = timezone.now()
    from_this_number = Gift.objects.filter(source="app", member_phone=phone)
    if from_this_number.filter(created_at__gte=now - timedelta(hours=1)).count() >= STARTS_PER_NUMBER_PER_HOUR:
        raise GiftError("Too many gifts from this number in the last hour. Wait an hour, then try again, or give at church.", status=429)

    if not give_again:
        recent = from_this_number.filter(
            branch=branch, amount=amount, created_at__gte=now - REPEAT_WINDOW,
            status__in=[Gift.PENDING, Gift.RECEIVED],
        ).exists()
        if recent:
            raise GiftError(
                f"You gave K{amount:,.2f} a few minutes ago. Give again?",
                status=409, repeat=True,
            )

    fee, total = fee_for(amount)
    try:
        with transaction.atomic():
            gift = Gift.objects.create(
                branch=branch,
                giving_type=giving_type,
                project=project,
                amount=amount,
                fee=fee,
                total_charged=total,
                member_name=name[:200],
                member_phone=phone,
                payment_method="momo",
                source="app",
                status=Gift.PENDING,
                client_key=client_key,
                receipt_token=secrets.token_urlsafe(32),
                reference_number=new_reference(),
            )
    except IntegrityError:
        # The same key arrived twice at the same moment: return the first.
        existing = Gift.objects.filter(client_key=client_key).first()
        if existing is None:
            raise
        return existing, False
    return gift, True


def narration_for(gift):
    kind = gift.project.title if gift.project_id else gift.get_giving_type_display()
    return f"UPCZ {gift.branch.name}: {kind}"


def send_collection(gift, callback_url=""):
    """Ask Lipila to collect the gift's total. Sent at most once per gift."""
    with transaction.atomic():
        locked = Gift.objects.select_for_update().get(pk=gift.pk)
        if locked.collection_sent_at is not None or locked.status != Gift.PENDING:
            return locked
        # Marked before sending: if we crash or time out, the status check
        # finds out what happened rather than sending it again.
        locked.collection_sent_at = timezone.now()
        locked.save(update_fields=["collection_sent_at"])

    try:
        answer = lipila.start_collection(
            reference=locked.reference_number,
            amount=locked.total_charged,
            phone=locked.member_phone,
            narration=narration_for(locked),
            callback_url=callback_url,
        )
    except lipila.LipilaUnavailable:
        return locked
    except lipila.LipilaRefused as error:
        return mark_failed(locked.reference_number, error.message or "Lipila could not start the payment.")

    status = str(answer.get("status", "")).lower()
    if status in (SUCCESS, FAILURE):
        return apply_result(locked.reference_number, answer) or locked
    return locked


def mark_failed(reference, message):
    with transaction.atomic():
        gift = Gift.objects.select_for_update().get(reference_number=reference)
        if gift.status == Gift.PENDING:
            gift.status = Gift.FAILED
            gift.gateway_message = message[:300]
            gift.save(update_fields=["status", "gateway_message"])
        return gift


def _differences(gift, data):
    problems = []
    try:
        amount = Decimal(str(data.get("amount"))).quantize(Decimal("0.01"))
    except Exception:
        amount = None
    if amount is not None and amount != gift.total_charged:
        problems.append(f"Lipila collected K{amount}, not K{gift.total_charged}.")
    number = normalise_phone(data.get("accountNumber"))
    if data.get("accountNumber") and number != gift.member_phone:
        problems.append("Lipila collected from a different number.")
    currency = data.get("currency")
    if currency and currency != gift.currency:
        problems.append(f"Lipila collected in {currency}.")
    return problems


def apply_result(reference, data):
    """Apply Lipila's answer about a collection, from a webhook or a status check.

    Returns the gift, or None when no app gift has that reference."""
    status = str(data.get("status", "")).lower()
    now = timezone.now()
    with transaction.atomic():
        gift = Gift.objects.select_for_update().filter(reference_number=reference, source="app").first()
        if gift is None:
            return None
        gift.status_checked_at = now
        fields = ["status_checked_at"]

        if status == SUCCESS:
            fields += _record_details(gift, data)
            problems = _differences(gift, data)
            if gift.status == Gift.FAILED:
                problems.append("Lipila reported this gift failed, then successful.")
            if gift.status == Gift.VOID:
                problems.append("Lipila reported success for a voided gift.")
            if gift.status in (Gift.RECEIVED, Gift.HELD) and not problems:
                pass  # Already applied.
            elif problems:
                logger.warning("Gift %s held for checking", gift.reference_number)
                gift.status = Gift.HELD
                gift.hold_reason = " ".join(problems)[:300]
                gift.received_at = gift.received_at or now
                fields += ["status", "hold_reason", "received_at"]
            else:
                gift.status = Gift.RECEIVED
                gift.received_at = now
                fields += ["status", "received_at"]
        elif status == FAILURE:
            fields += _record_details(gift, data)
            if gift.status in (Gift.PENDING, Gift.NO_ANSWER):
                gift.status = Gift.FAILED
                gift.gateway_message = str(data.get("message") or "")[:300]
                fields += ["status", "gateway_message"]
            elif gift.status in (Gift.RECEIVED, Gift.HELD):
                gift.status = Gift.HELD
                gift.hold_reason = "Lipila reported this gift successful, then failed."
                fields += ["status", "hold_reason"]
        gift.save(update_fields=sorted(set(fields)))
        return gift


def _record_details(gift, data):
    fields = []
    if data.get("paymentType") and not gift.network:
        gift.network = str(data["paymentType"])[:30]
        fields.append("network")
    if data.get("externalId") and not gift.external_id:
        gift.external_id = str(data["externalId"])[:100]
        fields.append("external_id")
    return fields


def check_gift(gift, now=None):
    """Ask Lipila about one gift that is still waiting, and apply the answer."""
    now = now or timezone.now()
    try:
        data = lipila.collection_status(gift.reference_number)
    except lipila.LipilaNotFound:
        data = {}
    except lipila.LipilaError:
        Gift.objects.filter(pk=gift.pk).update(status_checked_at=now)
        return gift

    if str(data.get("status", "")).lower() in (SUCCESS, FAILURE):
        return apply_result(gift.reference_number, data)

    with transaction.atomic():
        locked = Gift.objects.select_for_update().get(pk=gift.pk)
        locked.status_checked_at = now
        fields = ["status_checked_at"]
        if locked.status == Gift.PENDING and locked.created_at <= now - NO_ANSWER_AFTER:
            locked.status = Gift.NO_ANSWER
            fields.append("status")
        locked.save(update_fields=fields)
        return locked


def cancel_gift(gift, now=None):
    """Cancel an in-progress app gift when the giver asks to stop waiting.

    Checks Lipila once first so a payment that already went through is never
    marked cancelled. If Lipila later reports success for a voided gift,
    apply_result holds it for the treasurer to check."""
    if gift.status not in (Gift.PENDING, Gift.NO_ANSWER):
        return gift
    now = now or timezone.now()
    if gift.collection_sent_at is not None:
        gift = check_gift(gift, now) or gift
        if gift.status not in (Gift.PENDING, Gift.NO_ANSWER):
            return gift
    with transaction.atomic():
        locked = Gift.objects.select_for_update(of=("self",)).select_related("branch", "project").get(pk=gift.pk)
        if locked.status in (Gift.PENDING, Gift.NO_ANSWER):
            locked.status = Gift.VOID
            locked.void_reason = "Cancelled by the giver in the app."
            locked.save(update_fields=["status", "void_reason"])
        return locked


def waiting_gifts(now=None):
    """App gifts whose result we don't know yet, oldest check first."""
    now = now or timezone.now()
    return (
        Gift.objects.filter(source="app", created_at__lte=now - CHECK_AFTER)
        .filter(Q(status=Gift.PENDING) | Q(status=Gift.NO_ANSWER, created_at__gte=now - KEEP_CHECKING_FOR))
        .order_by("status_checked_at", "created_at")
    )


def check_waiting_gifts(limit=50):
    """The scheduled check: catches webhooks that never arrived."""
    now = timezone.now()
    counts = {"checked": 0, "received": 0, "failed": 0, "held": 0, "no_answer": 0}
    for gift in list(waiting_gifts(now)[:limit]):
        before = gift.status
        after = check_gift(gift, now)
        counts["checked"] += 1
        if after is not None and after.status != before and after.status in counts:
            counts[after.status] += 1
    return counts
