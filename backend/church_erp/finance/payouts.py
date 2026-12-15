"""Daily payouts of app gifts to each branch's own wallet (docs/design/GIVING.md).

Safeguards:
- nothing is sent while GIVING_PAYOUTS_ENABLED is off, or a branch's payouts are paused;
- a new or changed number waits WALLET_WAIT and must receive a K1 check first;
- one daily payout per branch per day (a database rule) with a fixed reference,
  and its gifts linked to it in the same database step, so a gift is never paid twice;
- only one payout run at a time;
- a payout with no clear answer is checked by its reference, never sent again;
- a failed payout frees its gifts for the next day's payout; anything that
  doesn't add up is held for a superuser to check.
"""
import logging
from contextlib import contextmanager
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, connection, transaction
from django.db.models import Sum
from django.utils import timezone

from church_erp.accounts.models import User
from church_erp.workspace.notify import notify

from . import lipila
from .giving import FAILURE, SUCCESS, normalise_phone
from .models import BranchWallet, GivingRecord as Gift, GivingSettings, Payout

logger = logging.getLogger(__name__)

WALLET_WAIT = timedelta(hours=24)
CHECK_AMOUNT = Decimal("1.00")
NO_RECORD_AFTER = timedelta(hours=1)
LOCK_KEY = 7_311_904_201  # Any fixed number: the Postgres lock for payout runs.
LINK = "/dashboard/giving"


def money(value):
    return f"K{value:,.2f}"


def payable_gifts(branch):
    """Received app gifts not yet in any payout. Held gifts are left out."""
    return Gift.objects.filter(branch=branch, source="app", status=Gift.RECEIVED, payout__isnull=True)


def tell(branch, text, *, superusers_only=False):
    people = list(User.objects.filter(is_superuser=True, is_active=True))
    if branch is not None and not superusers_only:
        people += list(User.objects.filter(branch=branch, role="finance_admin", is_active=True))
    notify(people, "giving", text, LINK)


@contextmanager
def payout_lock():
    """True when this run holds the lock; another run in progress gets False."""
    if connection.vendor != "postgresql":
        yield True
        return
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(%s)", [LOCK_KEY])
        held = cursor.fetchone()[0]
    try:
        yield held
    finally:
        if held:
            with connection.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_unlock(%s)", [LOCK_KEY])


def callback_url():
    return settings.LIPILA_CALLBACK_URL


# --- Starting payouts -----------------------------------------------------

def create_check(wallet, today):
    """The K1 check of a wallet's current number, unless one is under way or done."""
    checks = Payout.objects.filter(wallet=wallet, kind=Payout.CHECK, wallet_version=wallet.version)
    if checks.exclude(status=Payout.FAILED).exists() or checks.filter(for_date=today).exists():
        return None
    try:
        with transaction.atomic():
            return Payout.objects.create(
                branch=wallet.branch, wallet=wallet, kind=Payout.CHECK, for_date=today,
                reference=f"UPCZ-PV-{wallet.branch.slug}-{wallet.version}-{today:%Y%m%d}",
                account_number=wallet.number, wallet_version=wallet.version,
                amount=CHECK_AMOUNT,
            )
    except IntegrityError:
        return None


def create_daily(wallet, today):
    """Today's payout for one branch, with its gifts linked in the same step.

    Returns (payout or None, a note on why nothing was created)."""
    fee = Decimal(str(settings.LIPILA_PAYOUT_FEE))
    minimum = Decimal(str(settings.GIVING_MIN_PAYOUT))
    try:
        with transaction.atomic():
            locked = BranchWallet.objects.select_for_update().get(pk=wallet.pk)
            if Payout.objects.filter(branch=locked.branch, kind=Payout.DAILY, for_date=today).exists():
                return None, "done_today"
            gifts, total, left_out = [], Decimal("0"), 0
            for gift in payable_gifts(locked.branch).select_for_update().order_by("received_at", "pk"):
                if total + gift.amount > locked.daily_limit:
                    left_out += 1
                    continue
                gifts.append(gift.pk)
                total += gift.amount
            if not gifts:
                return None, "over_limit" if left_out else "nothing"
            if total - fee < minimum:
                return None, "too_small"
            payout = Payout.objects.create(
                branch=locked.branch, wallet=locked, kind=Payout.DAILY, for_date=today,
                reference=f"UPCZ-PO-{locked.branch.slug}-{today:%Y-%m-%d}",
                account_number=locked.number, wallet_version=locked.version,
                gifts_total=total, fee=fee, amount=total - fee,
            )
            linked = Gift.objects.filter(pk__in=gifts, payout__isnull=True).update(payout=payout)
            if linked != len(gifts):
                raise IntegrityError("A gift was linked to another payout at the same moment")
    except IntegrityError:
        return None, "done_today"
    if left_out:
        tell(locked.branch, f"{locked.branch.name}: the daily payout limit of {money(locked.daily_limit)} was "
                            f"reached. {left_out} gift(s) will wait for a later payout.", superusers_only=True)
    return payout, "created"


def narration_for(payout):
    if payout.kind == Payout.CHECK:
        return "UPCZ wallet check"
    return f"UPCZ giving {payout.for_date:%d %b %Y}"


def refusal_message(payout, error):
    """Why Lipila refused a payout, in words a treasurer can act on.

    Lipila answers 401, with no reason, both for a wrong key and for a payout
    the wallet can't cover with its fee (found in the sandbox). The branch is
    told the likely cause; only superusers see the church wallet's balance,
    since it holds every branch's gifts."""
    if error.status_code != 401:
        return error.message or "Lipila refused the payout."
    try:
        balance = lipila.balance()
    except lipila.LipilaError:
        balance = None
    needed = f"{money(payout.amount)} plus Lipila's payout fee"
    if balance is None:
        detail = f"Lipila gave no reason, and its balance could not be read. Check that the Lipila wallet holds {needed}, and that LIPILA_API_KEY is right."
    elif balance < payout.amount + payout.fee:
        detail = f"The Lipila wallet holds {money(balance)}, which can't cover {needed}. Add money to the wallet, and check LIPILA_PAYOUT_FEE matches Lipila's fee."
    else:
        detail = f"The Lipila wallet holds {money(balance)}. If that can't cover {needed}, add money to the wallet and check LIPILA_PAYOUT_FEE; otherwise check LIPILA_API_KEY."
    tell(payout.branch, f"{payout.branch.name}: Lipila refused payout {payout.reference} (401). {detail}", superusers_only=True)
    return "Lipila refused it, most likely because the church's Lipila wallet can't cover the payout and Lipila's fee. The church office has been told."


def send(payout):
    """Send a payout to Lipila. Sent at most once: a payout marked sent is
    only ever checked afterwards."""
    with transaction.atomic():
        locked = Payout.objects.select_for_update().get(pk=payout.pk)
        if locked.status != Payout.WAITING:
            return locked
        locked.status = Payout.SENT
        locked.sent_at = timezone.now()
        locked.save(update_fields=["status", "sent_at"])
    try:
        answer = lipila.start_disbursement(
            reference=locked.reference, amount=locked.amount, phone=locked.account_number,
            narration=narration_for(locked), callback_url=callback_url(),
        )
    except lipila.LipilaUnavailable:
        return locked
    except lipila.LipilaRefused as error:
        return apply_result(locked.reference, {"status": "Failed", "message": refusal_message(locked, error)})
    if str(answer.get("status", "")).lower() in (SUCCESS, FAILURE):
        return apply_result(locked.reference, answer) or locked
    return locked


def run_payouts():
    """The daily payout run. Safe to call more than once a day."""
    if not settings.GIVING_PAYOUTS_ENABLED or not GivingSettings.current().payouts_on:
        return {"enabled": False}
    counts = {"enabled": True, "paid_out": 0, "checks_sent": 0, "waiting_for_wallet": 0, "skipped": 0}
    with payout_lock() as held:
        if not held:
            return {**counts, "note": "Another payout run is in progress."}
        today = timezone.localdate()
        now = timezone.now()
        # Payouts created but never sent (a crash between the two steps).
        for payout in Payout.objects.filter(status=Payout.WAITING):
            send(payout)
        for wallet in BranchWallet.objects.select_related("branch").filter(payouts_paused=False, branch__is_active=True):
            if wallet.verified_at is None:
                check = create_check(wallet, today)
                if check is not None:
                    send(check)
                    counts["checks_sent"] += 1
                counts["waiting_for_wallet"] += 1
                continue
            if wallet.usable_from > now:
                counts["waiting_for_wallet"] += 1
                continue
            payout, _ = create_daily(wallet, today)
            if payout is None:
                counts["skipped"] += 1
                continue
            send(payout)
            counts["paid_out"] += 1
    counts["check"] = reconcile()
    return counts


# --- Lipila's answers ------------------------------------------------------

def _differences(payout, data):
    problems = []
    try:
        amount = Decimal(str(data.get("amount"))).quantize(Decimal("0.01"))
    except ArithmeticError:
        amount = None
    if data.get("amount") is not None and amount != payout.amount:
        problems.append(f"Lipila sent {money(amount) if amount is not None else 'an unclear amount'}, not {money(payout.amount)}.")
    if data.get("accountNumber") and normalise_phone(data["accountNumber"]) != payout.account_number:
        problems.append("Lipila sent it to a different number.")
    return problems


def _hold(payout, reason):
    payout.status = Payout.HELD
    payout.hold_reason = reason[:300]
    logger.warning("Payout %s held for checking", payout.reference)
    tell(payout.branch, f"{payout.branch.name}: payout {payout.reference} is held for checking. {reason}", superusers_only=True)
    return ["status", "hold_reason"]


def apply_result(reference, data):
    """Apply Lipila's answer about a payout, from a webhook or a status check."""
    status = str(data.get("status", "")).lower()
    now = timezone.now()
    with transaction.atomic():
        payout = Payout.objects.select_for_update().select_related("branch", "wallet").filter(reference=reference).first()
        if payout is None:
            return None
        payout.status_checked_at = now
        fields = ["status_checked_at"]
        if data.get("externalId") and not payout.external_id:
            payout.external_id = str(data["externalId"])[:100]
            fields.append("external_id")

        if status == SUCCESS:
            problems = _differences(payout, data)
            if payout.status == Payout.FAILED:
                problems.append("Lipila reported this payout failed, then successful; its gifts may be in another payout.")
            if payout.status in (Payout.PAID, Payout.HELD) and not problems:
                pass  # Already applied.
            elif problems:
                fields += _hold(payout, " ".join(problems))
            else:
                payout.status = Payout.PAID
                payout.paid_at = now
                fields += ["status", "paid_at"]
                if payout.kind == Payout.CHECK:
                    _wallet_checked(payout, now)
        elif status == FAILURE:
            if payout.status in (Payout.WAITING, Payout.SENT):
                payout.status = Payout.FAILED
                payout.gateway_message = str(data.get("message") or "")[:300]
                fields += ["status", "gateway_message"]
                # Its gifts go back to waiting, for the next day's payout.
                payout.gifts.update(payout=None)
                what = "The K1 check of the new number" if payout.kind == Payout.CHECK else f"The payout of {money(payout.amount)}"
                tell(payout.branch, f"{payout.branch.name}: {what} failed ({payout.gateway_message or 'no reason given'}). "
                                    "It will be tried again tomorrow.")
            elif payout.status == Payout.PAID:
                fields += _hold(payout, "Lipila reported this payout successful, then failed.")
        payout.save(update_fields=sorted(set(fields)))
        return payout


def _wallet_checked(payout, now):
    wallet = BranchWallet.objects.select_for_update().get(pk=payout.wallet_id)
    if wallet.version == payout.wallet_version and wallet.number == payout.account_number and wallet.verified_at is None:
        wallet.verified_at = now
        wallet.save(update_fields=["verified_at"])
        tell(wallet.branch, f"{wallet.branch.name}: the K1 check reached {wallet.number}. Payouts to it can start "
                            f"from {timezone.localtime(wallet.usable_from):%d %b %Y %H:%M}.")


def check_payout(payout, now=None):
    """Ask Lipila about one payout we haven't heard back about."""
    now = now or timezone.now()
    try:
        data = lipila.disbursement_status(payout.reference)
    except lipila.LipilaNotFound:
        data = {}
    except lipila.LipilaError:
        Payout.objects.filter(pk=payout.pk).update(status_checked_at=now)
        return payout
    if str(data.get("status", "")).lower() in (SUCCESS, FAILURE):
        return apply_result(payout.reference, data)
    with transaction.atomic():
        locked = Payout.objects.select_for_update().select_related("branch").get(pk=payout.pk)
        locked.status_checked_at = now
        fields = ["status_checked_at"]
        # Never sent again: if Lipila has no record after an hour, a person decides.
        if not data and locked.status == Payout.SENT and locked.sent_at and locked.sent_at <= now - NO_RECORD_AFTER:
            fields += _hold(locked, "Lipila has no record of this payout. Check the Lipila dashboard before paying it another way.")
        locked.save(update_fields=fields)
        return locked


def check_sent_payouts(limit=50):
    counts = {"checked": 0, "paid": 0, "failed": 0, "held": 0}
    for payout in list(Payout.objects.filter(status=Payout.SENT).order_by("status_checked_at", "sent_at")[:limit]):
        before = payout.status
        after = check_payout(payout)
        counts["checked"] += 1
        if after is not None and after.status != before and after.status in counts:
            counts[after.status] += 1
    return counts


# --- The daily check -------------------------------------------------------

def reconcile():
    """Every received gift is in one payout or still waiting, and Lipila holds
    at least the money still to be paid out. Superusers are told of problems."""
    problems = []
    app_gifts = Gift.objects.filter(source="app")
    stray = app_gifts.filter(payout__status=Payout.FAILED).count()
    if stray:
        problems.append(f"{stray} gift(s) are still linked to failed payouts.")
    wrong_kind = app_gifts.filter(payout__isnull=False).exclude(status=Gift.RECEIVED).exclude(status=Gift.VOID).count()
    if wrong_kind:
        problems.append(f"{wrong_kind} gift(s) in payouts are not marked received.")
    for payout in Payout.objects.filter(kind=Payout.DAILY).exclude(status=Payout.FAILED).filter(
            for_date__gte=timezone.localdate() - timedelta(days=7)):
        linked = payout.gifts.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        if linked != payout.gifts_total:
            problems.append(f"{payout.reference} covers {money(linked)} of gifts but was worked out as {money(payout.gifts_total)}.")

    waiting = payable_gifts_total()
    in_flight = Payout.objects.filter(status__in=[Payout.WAITING, Payout.SENT]).aggregate(total=Sum("amount"))["total"] or Decimal("0")
    report = {"waiting": str(waiting), "in_flight": str(in_flight), "balance": None, "problems": problems}
    try:
        balance = lipila.balance()
    except lipila.LipilaError:
        problems.append("Lipila's balance could not be read.")
    else:
        report["balance"] = str(balance)
        if balance < waiting:
            problems.append(f"Lipila's balance ({money(balance)}) is less than the gifts waiting to be paid out ({money(waiting)}).")
    if problems:
        tell(None, "Giving check: " + " ".join(problems))
    return report


def payable_gifts_total():
    return (Gift.objects.filter(source="app", status=Gift.RECEIVED, payout__isnull=True)
            .aggregate(total=Sum("amount"))["total"] or Decimal("0"))
