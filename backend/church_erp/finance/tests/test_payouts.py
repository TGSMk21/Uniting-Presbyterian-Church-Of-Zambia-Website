"""Branch wallets and daily payouts, with every safeguard in docs/design/GIVING.md.
Lipila is simulated."""
import uuid
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.db import IntegrityError, transaction
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from church_erp.accounts.models import User
from church_erp.accounts.tests.test_two_factor import current_code, enable_two_factor
from church_erp.core.models import StaffChange
from church_erp.core.tests.helpers import make_branch
from church_erp.finance import lipila, payouts
from church_erp.finance.models import BranchWallet, GivingRecord as Gift, Payout
from church_erp.workspace.models import Notification

SETTINGS = dict(
    LIPILA_API_KEY="Lsk_test", GIVING_PAYOUTS_ENABLED=True, LIPILA_PAYOUT_FEE="0", GIVING_MIN_PAYOUT="10",
    GIVING_DAILY_LIMIT="20000", SYNC_TOKEN="task-token", LIPILA_CALLBACK_URL="https://api.test/hook/",
    OTP_TOTP_THROTTLE_FACTOR=0,
)
SEND = "church_erp.finance.lipila.start_disbursement"
STATUS = "church_erp.finance.lipila.disbursement_status"
BALANCE = "church_erp.finance.lipila.balance"


@override_settings(**SETTINGS)
class PayoutTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.alpha = make_branch("alpha")
        cls.beta = make_branch("beta")
        cls.boss = User.objects.create_superuser("boss", password="pw", email="")
        cls.treasurer = User.objects.create_user("treasurer", password="pw", is_staff=True, branch=cls.alpha, role="finance_admin")
        cls.other_treasurer = User.objects.create_user("other", password="pw", is_staff=True, branch=cls.beta, role="finance_admin")

    def wallet(self, branch=None, *, verified=True, ready=True, limit="20000", number="260971234567"):
        now = timezone.now()
        return BranchWallet.objects.create(
            branch=branch or self.alpha, network="airtel", number=number, name_on_wallet="UPCZ Alpha",
            daily_limit=Decimal(limit), changed_at=now - timedelta(days=2),
            usable_from=now - timedelta(days=1) if ready else now + timedelta(hours=23),
            verified_at=now - timedelta(days=1) if verified else None,
        )

    def gift(self, amount="100", branch=None, status=Gift.RECEIVED, source="app"):
        return Gift.objects.create(
            branch=branch or self.alpha, amount=Decimal(amount), giving_type="tithe", payment_method="momo",
            reference_number=f"UPCZ-G-{uuid.uuid4().hex[:12]}", source=source, status=status,
            member_phone="260971111111", total_charged=Decimal(amount), received_at=timezone.now(),
        )

    def run_payouts(self, answer=None, balance=Decimal("1000000")):
        patch = {"side_effect": answer} if isinstance(answer, Exception) else {"return_value": answer or {"status": "Pending"}}
        with mock.patch(SEND, **patch) as sent, mock.patch(BALANCE, return_value=balance):
            result = payouts.run_payouts()
        return result, sent

    def lipila_says(self, payout, status, **extra):
        return payouts.apply_result(payout.reference, {
            "referenceId": payout.reference, "status": status, "amount": float(payout.amount),
            "accountNumber": payout.account_number, "externalId": "AM-PO-1", **extra})

    def tomorrow(self):
        return mock.patch("django.utils.timezone.localdate", return_value=timezone.localdate() + timedelta(days=1))

    def notes(self, person):
        return list(Notification.objects.filter(person=person, kind="giving").values_list("text", flat=True))


class DailyPayoutTests(PayoutTestCase):
    def test_nothing_is_sent_while_payouts_are_switched_off(self):
        self.wallet()
        self.gift()
        with override_settings(GIVING_PAYOUTS_ENABLED=False):
            result, sent = self.run_payouts()
        self.assertEqual(result, {"enabled": False})
        sent.assert_not_called()

    def test_a_branch_gets_one_payout_of_its_received_gifts(self):
        self.wallet()
        gifts = [self.gift("100"), self.gift("50.50")]
        self.gift("70", branch=self.beta)  # No wallet: waits.
        result, sent = self.run_payouts()
        payout = Payout.objects.get()
        self.assertEqual(result["paid_out"], 1)
        self.assertEqual((payout.kind, payout.status, payout.gifts_total, payout.amount),
                         ("daily", "sent", Decimal("150.50"), Decimal("150.50")))
        self.assertEqual(payout.reference, f"UPCZ-PO-alpha-{timezone.localdate():%Y-%m-%d}")
        self.assertEqual(set(payout.gifts.all()), set(gifts))
        sent.assert_called_once()
        self.assertEqual(sent.call_args.kwargs["reference"], payout.reference)
        self.assertEqual(sent.call_args.kwargs["amount"], Decimal("150.50"))
        self.assertEqual(sent.call_args.kwargs["phone"], "260971234567")
        self.assertEqual(sent.call_args.kwargs["callback_url"], "https://api.test/hook/")

    def test_running_twice_a_day_sends_nothing_more_and_later_gifts_wait_for_tomorrow(self):
        self.wallet()
        self.gift()
        self.run_payouts()
        late = self.gift("40")
        result, sent = self.run_payouts()
        sent.assert_not_called()
        self.assertEqual(Payout.objects.count(), 1)
        self.assertIsNone(Gift.objects.get(pk=late.pk).payout)
        with self.tomorrow():
            self.run_payouts()
        self.assertEqual(Gift.objects.get(pk=late.pk).payout.for_date, timezone.localdate() + timedelta(days=1))

    def test_the_database_allows_one_daily_payout_per_branch_per_day(self):
        wallet = self.wallet()
        fields = dict(branch=self.alpha, wallet=wallet, kind="daily", for_date=timezone.localdate(),
                      account_number=wallet.number, wallet_version=1, amount=Decimal("10"))
        Payout.objects.create(reference="UPCZ-PO-a", **fields)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Payout.objects.create(reference="UPCZ-PO-b", **fields)

    def test_only_received_app_gifts_are_paid_out(self):
        self.wallet()
        paid = self.gift("100")
        for status in (Gift.PENDING, Gift.HELD, Gift.FAILED, Gift.NO_ANSWER, Gift.VOID):
            self.gift("100", status=status)
        self.gift("100", source="staff")
        self.run_payouts()
        self.assertEqual(list(Payout.objects.get().gifts.all()), [paid])

    def test_the_payout_fee_comes_from_the_payout(self):
        self.wallet()
        self.gift("100")
        with override_settings(LIPILA_PAYOUT_FEE="2.50"):
            _, sent = self.run_payouts()
        payout = Payout.objects.get()
        self.assertEqual((payout.gifts_total, payout.fee, payout.amount), (Decimal("100"), Decimal("2.50"), Decimal("97.50")))
        self.assertEqual(sent.call_args.kwargs["amount"], Decimal("97.50"))

    def test_small_sums_wait(self):
        self.wallet()
        self.gift("5")
        _, sent = self.run_payouts()
        sent.assert_not_called()
        self.assertFalse(Payout.objects.exists())

    def test_the_daily_limit_holds_back_the_rest_and_superusers_are_told(self):
        self.wallet(limit="700")
        self.gift("300"), self.gift("300")
        third = self.gift("300")
        self.run_payouts()
        payout = Payout.objects.get()
        self.assertEqual(payout.amount, Decimal("600"))
        self.assertIsNone(Gift.objects.get(pk=third.pk).payout)
        self.assertTrue(any("limit" in text for text in self.notes(self.boss)))
        self.assertFalse(self.notes(self.treasurer))

    def test_paused_branches_get_nothing(self):
        wallet = self.wallet()
        wallet.payouts_paused = True
        wallet.save()
        self.gift()
        _, sent = self.run_payouts()
        sent.assert_not_called()

    def test_a_payout_created_but_never_sent_is_sent_by_the_next_run(self):
        wallet = self.wallet()
        payout = Payout.objects.create(branch=self.alpha, wallet=wallet, kind="daily", for_date=timezone.localdate(),
                                       reference="UPCZ-PO-alpha-x", account_number=wallet.number, wallet_version=1,
                                       amount=Decimal("20"))
        _, sent = self.run_payouts()
        self.assertEqual(sent.call_args.kwargs["reference"], payout.reference)


class NewWalletTests(PayoutTestCase):
    def test_a_new_number_gets_one_k1_check_and_no_payout_until_checked_and_24_hours_pass(self):
        wallet = self.wallet(verified=False, ready=False)
        self.gift()
        result, sent = self.run_payouts()
        check = Payout.objects.get()
        self.assertEqual((check.kind, check.amount, result["checks_sent"]), ("check", Decimal("1.00"), 1))
        self.assertEqual(sent.call_args.kwargs["amount"], Decimal("1.00"))
        _, sent = self.run_payouts()
        sent.assert_not_called()  # The check is under way: not sent again.

        self.lipila_says(check, "Successful")
        wallet.refresh_from_db()
        self.assertIsNotNone(wallet.verified_at)
        self.assertTrue(any("K1 check reached" in text for text in self.notes(self.treasurer)))
        _, sent = self.run_payouts()
        sent.assert_not_called()  # Still inside the 24 hours.

        BranchWallet.objects.filter(pk=wallet.pk).update(usable_from=timezone.now() - timedelta(minutes=1))
        self.run_payouts()
        self.assertTrue(Payout.objects.filter(kind="daily").exists())

    def test_a_failed_check_is_tried_again_the_next_day(self):
        self.wallet(verified=False)
        self.run_payouts()
        self.lipila_says(Payout.objects.get(), "Failed", message="Invalid account")
        _, sent = self.run_payouts()
        sent.assert_not_called()
        with self.tomorrow():
            _, sent = self.run_payouts()
        sent.assert_called_once()
        self.assertEqual(Payout.objects.filter(kind="check").count(), 2)

    def test_a_check_for_an_old_number_does_not_approve_the_new_one(self):
        wallet = self.wallet(verified=False)
        self.run_payouts()
        check = Payout.objects.get()
        BranchWallet.objects.filter(pk=wallet.pk).update(number="260961234567", version=2)
        self.lipila_says(check, "Successful")
        wallet.refresh_from_db()
        self.assertIsNone(wallet.verified_at)


class LipilaAnswerTests(PayoutTestCase):
    def setUp(self):
        super().setUp()
        self.wallet()
        self.gifts = [self.gift("100"), self.gift("60")]
        self.run_payouts()
        self.payout = Payout.objects.get()

    def test_success_marks_the_payout_paid(self):
        self.lipila_says(self.payout, "Successful")
        self.payout.refresh_from_db()
        self.assertEqual((self.payout.status, self.payout.external_id), ("paid", "AM-PO-1"))

    def test_a_failure_frees_the_gifts_for_tomorrow_and_treasurers_are_told(self):
        self.lipila_says(self.payout, "Failed", message="Wallet limit reached")
        self.payout.refresh_from_db()
        self.assertEqual(self.payout.status, "failed")
        self.assertFalse(Gift.objects.filter(payout__isnull=False).exists())
        self.assertTrue(any("Wallet limit reached" in text for text in self.notes(self.treasurer)))
        self.assertTrue(any("Wallet limit reached" in text for text in self.notes(self.boss)))
        self.assertFalse(self.notes(self.other_treasurer))
        with self.tomorrow():
            self.run_payouts()
        retry = Payout.objects.exclude(pk=self.payout.pk).get()
        self.assertEqual(set(retry.gifts.all()), set(self.gifts))

    def test_answers_repeated_change_nothing(self):
        self.lipila_says(self.payout, "Successful")
        paid_at = Payout.objects.get().paid_at
        self.lipila_says(self.payout, "Successful")
        self.assertEqual(Payout.objects.get().paid_at, paid_at)

    def test_success_after_failure_is_held_for_a_superuser(self):
        self.lipila_says(self.payout, "Failed")
        self.lipila_says(self.payout, "Successful")
        self.assertEqual(Payout.objects.get().status, "held")
        self.assertTrue(any("held for checking" in text for text in self.notes(self.boss)))

    def test_failure_after_success_is_held(self):
        self.lipila_says(self.payout, "Successful")
        self.lipila_says(self.payout, "Failed")
        self.assertEqual(Payout.objects.get().status, "held")
        self.assertEqual(Gift.objects.filter(payout=self.payout).count(), 2)

    def test_a_different_amount_or_number_is_held(self):
        self.lipila_says(self.payout, "Successful", amount=1.0)
        self.assertEqual(Payout.objects.get().status, "held")

    def test_the_webhook_routes_payout_answers_here(self):
        from church_erp.finance.tests.test_giving import SECRET
        from church_erp.finance import webhooks
        import json
        import time
        body = json.dumps({"referenceId": self.payout.reference, "status": "Successful", "amount": 160.0,
                           "accountNumber": "260971234567", "type": "Disbursement"}).encode()
        stamp = str(int(time.time()))
        with override_settings(LIPILA_WEBHOOK_SECRET=SECRET):
            response = self.client.generic("POST", reverse("lipila-webhook"), body, content_type="application/json",
                                           HTTP_WEBHOOK_ID="msg_po", HTTP_WEBHOOK_TIMESTAMP=stamp,
                                           HTTP_WEBHOOK_SIGNATURE=webhooks.signature_for(SECRET, "msg_po", stamp, body))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Payout.objects.get().status, "paid")


class NoClearAnswerTests(PayoutTestCase):
    def setUp(self):
        super().setUp()
        self.wallet()
        self.gift("100")

    def check(self, answer):
        patch = {"side_effect": answer} if isinstance(answer, Exception) else {"return_value": answer}
        with mock.patch(STATUS, **patch) as asked:
            response = self.client.post(reverse("giving-check"), HTTP_X_SYNC_TOKEN="task-token")
        return response, asked

    def test_a_timed_out_payout_is_checked_never_sent_again(self):
        _, sent = self.run_payouts(lipila.LipilaUnavailable("timeout"))
        sent.assert_called_once()
        payout = Payout.objects.get()
        self.assertEqual(payout.status, "sent")
        _, sent = self.run_payouts()
        sent.assert_not_called()
        response, asked = self.check({"status": "Successful", "amount": 100.0, "accountNumber": "260971234567"})
        asked.assert_called_once_with(payout.reference)
        self.assertEqual(response.json()["payouts"]["paid"], 1)
        self.assertEqual(Payout.objects.get().status, "paid")

    def test_a_payout_lipila_never_heard_of_is_held_after_an_hour_not_resent(self):
        self.run_payouts(lipila.LipilaUnavailable("timeout"))
        self.check(lipila.LipilaNotFound("", 404))
        self.assertEqual(Payout.objects.get().status, "sent")
        Payout.objects.update(sent_at=timezone.now() - timedelta(hours=2))
        self.check(lipila.LipilaNotFound("", 404))
        payout = Payout.objects.get()
        self.assertEqual(payout.status, "held")
        self.assertEqual(payout.gifts.count(), 1, "the gifts stay with it, so they can't be paid twice")

    def test_a_refused_payout_fails_and_frees_its_gifts(self):
        self.run_payouts(lipila.LipilaRefused("Insufficient balance", 400))
        self.assertEqual(Payout.objects.get().status, "failed")
        self.assertFalse(Gift.objects.filter(payout__isnull=False).exists())


    def test_a_401_tells_the_branch_the_likely_cause_and_superusers_the_balance(self):
        """Lipila answers 401 with no reason when the wallet can't cover a payout and its fee."""
        self.run_payouts(lipila.LipilaRefused("", 401), balance=Decimal("40"))
        payout = Payout.objects.get()
        self.assertEqual(payout.status, "failed")
        self.assertIn("can't cover the payout and Lipila's fee", payout.gateway_message)
        self.assertTrue(any("can't cover" in t for t in self.notes(self.treasurer)))
        self.assertFalse(any("K40" in t for t in self.notes(self.treasurer)), "the church balance is for superusers only")
        self.assertTrue(any("holds K40.00" in t and "LIPILA_PAYOUT_FEE" in t for t in self.notes(self.boss)))

    def test_a_401_with_enough_money_points_at_the_key_too(self):
        self.run_payouts(lipila.LipilaRefused("", 401))
        self.assertTrue(any("LIPILA_API_KEY" in t for t in self.notes(self.boss)))

    def test_a_401_when_the_balance_cannot_be_read_still_says_what_to_check(self):
        with mock.patch(SEND, side_effect=lipila.LipilaRefused("", 401)), \
                mock.patch(BALANCE, side_effect=lipila.LipilaRefused("", 401)):
            payouts.run_payouts()
        self.assertEqual(Payout.objects.get().status, "failed")
        self.assertTrue(any("could not be read" in t for t in self.notes(self.boss)))


class ReconcileTests(PayoutTestCase):
    def test_a_balance_below_the_waiting_gifts_is_reported(self):
        self.gift("500", branch=self.beta)
        result, _ = self.run_payouts(balance=Decimal("100"))
        self.assertTrue(result["check"]["problems"])
        self.assertTrue(any("balance" in text for text in self.notes(self.boss)))

    def test_all_in_order_reports_nothing(self):
        self.wallet()
        self.gift("100")
        result, _ = self.run_payouts()
        self.assertEqual(result["check"]["problems"], [])
        self.assertFalse(self.notes(self.boss))

    def test_a_gift_left_on_a_failed_payout_is_reported(self):
        self.wallet()
        gift = self.gift("100")
        self.run_payouts()
        Payout.objects.update(status="failed")  # Without freeing its gifts.
        self.assertEqual(Gift.objects.get(pk=gift.pk).payout.status, "failed")
        with mock.patch(BALANCE, return_value=Decimal("1000")):
            report = payouts.reconcile()
        self.assertTrue(any("failed payouts" in problem for problem in report["problems"]))


class TaskTests(PayoutTestCase):
    def test_the_payout_task_needs_its_token(self):
        self.assertEqual(self.client.post(reverse("giving-payouts"), HTTP_X_SYNC_TOKEN="no").status_code, 403)

    def test_the_payout_task_runs(self):
        self.wallet()
        self.gift()
        with mock.patch(SEND, return_value={"status": "Pending"}), mock.patch(BALANCE, return_value=Decimal("500")):
            response = self.client.post(reverse("giving-payouts"), HTTP_X_SYNC_TOKEN="task-token")
        self.assertEqual(response.json()["paid_out"], 1)

    def test_nothing_runs_while_giving_is_closed(self):
        with override_settings(LIPILA_API_KEY=""), mock.patch(SEND) as sent:
            response = self.client.post(reverse("giving-payouts"), HTTP_X_SYNC_TOKEN="task-token")
        self.assertFalse(response.json()["enabled"])
        sent.assert_not_called()


class WalletApiTests(PayoutTestCase):
    def setUp(self):
        super().setUp()
        self.device = enable_two_factor(self.boss)
        self.client.force_authenticate(self.boss)

    def add(self, **fields):
        body = {"branch": "alpha", "number": "0971234567", "name_on_wallet": "UPCZ Alpha Treasury",
                **fields}
        if "code" not in body:
            body["code"] = current_code(self.device)
        return self.client.post(reverse("staff-giving-wallets-list"), body, format="json")

    def test_a_superuser_adds_a_wallet_with_a_code(self):
        response = self.add()
        self.assertEqual(response.status_code, 201, response.data)
        wallet = BranchWallet.objects.get()
        self.assertEqual((wallet.network, wallet.number, wallet.daily_limit), ("airtel", "260971234567", Decimal("20000")))
        self.assertIsNone(wallet.verified_at)
        self.assertGreater(wallet.usable_from, timezone.now() + timedelta(hours=23))
        self.assertTrue(StaffChange.objects.filter(section="giving-wallets", action="added").exists())
        self.assertTrue(self.notes(self.treasurer))
        self.assertFalse(self.notes(self.other_treasurer))
        self.assertNotIn("code", response.data)

    def test_the_network_is_worked_out_from_the_number(self):
        for number, network in (("0961234567", "mtn"), ("0551234567", "zamtel"), ("0771234567", "airtel")):
            BranchWallet.objects.all().delete()
            with self.subTest(number=number):
                self.assertEqual(self.add(number=number).data["network"], network)

    def test_a_wrong_or_missing_code_changes_nothing(self):
        self.assertEqual(self.add(code="000000").status_code, 400)
        self.assertEqual(self.add(code="").status_code, 400)
        self.assertFalse(BranchWallet.objects.exists())

    def test_a_superuser_without_two_step_cannot_change_wallets(self):
        self.device.delete()
        self.assertEqual(self.add(code="123456").status_code, 403)

    def test_only_superusers_may_see_or_change_wallets(self):
        self.client.force_authenticate(self.treasurer)
        self.assertEqual(self.client.get(reverse("staff-giving-wallets-list")).status_code, 403)
        self.assertEqual(self.add().status_code, 403)

    def test_one_wallet_per_branch_and_bad_numbers_are_refused(self):
        self.add()
        self.assertEqual(self.add().status_code, 400)
        self.assertEqual(self.add(branch="beta", number="0211234567").status_code, 400)

    def test_changing_the_number_starts_the_wait_and_check_again(self):
        self.add()
        wallet = BranchWallet.objects.get()
        BranchWallet.objects.filter(pk=wallet.pk).update(verified_at=timezone.now(), usable_from=timezone.now())
        url = reverse("staff-giving-wallets-detail", args=[wallet.pk])
        response = self.client.patch(url, {"number": "0961234567", "code": current_code(self.device)}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        wallet.refresh_from_db()
        self.assertEqual((wallet.version, wallet.network, wallet.verified_at), (2, "mtn", None))
        self.assertGreater(wallet.usable_from, timezone.now() + timedelta(hours=23))
        self.assertTrue(any("260971234567 to 260961234567" in text for text in self.notes(self.treasurer)))

    def test_changing_only_the_limit_keeps_the_wallet_in_use(self):
        self.add()
        wallet = BranchWallet.objects.get()
        BranchWallet.objects.filter(pk=wallet.pk).update(verified_at=timezone.now())
        url = reverse("staff-giving-wallets-detail", args=[wallet.pk])
        response = self.client.patch(url, {"daily_limit": "5000", "code": current_code(self.device)}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        wallet.refresh_from_db()
        self.assertEqual((wallet.daily_limit, wallet.version), (Decimal("5000"), 1))
        self.assertIsNotNone(wallet.verified_at)
        self.assertEqual(self.client.patch(url, {"daily_limit": "1"}, format="json").status_code, 400)
