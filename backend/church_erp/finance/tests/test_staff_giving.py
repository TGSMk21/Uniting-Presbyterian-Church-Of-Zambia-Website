"""The dashboard's Giving section (docs/design/GIVING.md, "The staff dashboard")."""
import uuid
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from church_erp.accounts.models import User
from church_erp.accounts.tests.test_two_factor import current_code, enable_two_factor
from church_erp.content.models import Project
from church_erp.core.models import StaffChange
from church_erp.core.tests.helpers import make_branch
from church_erp.finance import payouts
from church_erp.finance.models import BranchWallet, GivingRecord as Gift, GivingSettings, Payout
from church_erp.workspace.models import Notification


@override_settings(OTP_TOTP_THROTTLE_FACTOR=0, LIPILA_API_KEY="Lsk_test", GIVING_PAYOUTS_ENABLED=True)
class StaffGivingTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.alpha = make_branch("alpha")
        cls.beta = make_branch("beta")
        cls.boss = User.objects.create_superuser("boss", password="pw", email="")
        cls.treasurer = User.objects.create_user("treasurer", password="pw", is_staff=True, branch=cls.alpha, role="finance_admin")
        cls.roof = Project.objects.create(branch=cls.alpha, title="Roof", status="ONGOING", description="d", start_date=date(2026, 1, 1))
        cls.beta_hall = Project.objects.create(branch=cls.beta, title="Hall", status="ONGOING", description="d", start_date=date(2026, 1, 1))

    def app_gift(self, amount="100", status=Gift.RECEIVED, branch=None, kind="tithe", **extra):
        return Gift.objects.create(
            branch=branch or self.alpha, amount=Decimal(amount), giving_type=kind, payment_method="momo",
            reference_number=f"UPCZ-G-{uuid.uuid4().hex[:12]}", source="app", status=status,
            member_phone="260971234567", total_charged=Decimal(amount), received_at=timezone.now(), **extra,
        )

    def url(self, name, *args, scope="alpha"):
        return reverse(name, args=[scope, *args])

    def as_treasurer(self):
        self.client.force_authenticate(self.treasurer)

    def as_boss(self):
        self.client.force_authenticate(self.boss)
        return enable_two_factor(self.boss)


class HandEnteredTests(StaffGivingTestCase):
    def add(self, **fields):
        body = {"giving_type": "offering", "amount": "250.00", "payment_method": "cash", "member_name": "", **fields}
        return self.client.post(self.url("staff-giving-list"), body, format="json")

    def test_a_treasurer_adds_sunday_cash_and_it_is_recorded(self):
        self.as_treasurer()
        response = self.add(date=str(timezone.localdate() - timedelta(days=2)), notes="Sunday service")
        self.assertEqual(response.status_code, 201, response.data)
        gift = Gift.objects.get()
        self.assertEqual((gift.source, gift.status, gift.recorded_by, gift.branch), ("staff", "received", self.treasurer, self.alpha))
        self.assertTrue(gift.reference_number.startswith("UPCZ-H-"))
        self.assertEqual(response.data["received_on"], timezone.localdate() - timedelta(days=2))
        self.assertEqual(response.data["recorded_by_name"], "treasurer")
        self.assertTrue(StaffChange.objects.filter(section="giving", action="added", branch=self.alpha).exists())

    def test_bad_hand_entered_records_are_refused(self):
        self.as_treasurer()
        cases = [
            {"payment_method": "momo"},
            {"amount": "0"},
            {"amount": "-5"},
            {"date": str(timezone.localdate() + timedelta(days=1))},
            {"giving_type": "project"},
            {"giving_type": "project", "project": self.beta_hall.pk},
        ]
        for fields in cases:
            with self.subTest(fields=fields):
                self.assertEqual(self.add(**fields).status_code, 400)
        self.assertFalse(Gift.objects.exists())

    def test_a_gift_to_one_of_the_branch_projects(self):
        self.as_treasurer()
        response = self.add(giving_type="project", project=self.roof.pk)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["project_title"], "Roof")

    def test_a_reference_must_be_unique(self):
        self.as_treasurer()
        self.assertEqual(self.add(reference_number="SLIP-1").status_code, 201)
        self.assertEqual(self.add(reference_number="SLIP-1").status_code, 400)

    def test_a_treasurer_corrects_and_voids_their_own_records(self):
        self.as_treasurer()
        gift_id = self.add().data["id"]
        response = self.client.patch(self.url("staff-giving-detail", gift_id), {"amount": "260.00"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(StaffChange.objects.filter(section="giving", action="changed", changes=["amount"]).exists())
        self.assertEqual(self.client.post(self.url("staff-giving-void", gift_id), {}, format="json").status_code, 400)
        response = self.client.post(self.url("staff-giving-void", gift_id), {"reason": "Counted twice"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data["status"], response.data["void_reason"]), ("void", "Counted twice"))
        self.assertEqual(self.client.patch(self.url("staff-giving-detail", gift_id), {"amount": "1"}, format="json").status_code, 400)
        self.assertEqual(Gift.objects.count(), 1, "never deleted")

    def test_no_deleting(self):
        self.as_treasurer()
        gift_id = self.add().data["id"]
        self.assertEqual(self.client.delete(self.url("staff-giving-detail", gift_id)).status_code, 405)


class AppGiftTests(StaffGivingTestCase):
    def test_a_treasurer_may_only_add_notes_to_an_app_gift(self):
        self.as_treasurer()
        gift = self.app_gift()
        url = self.url("staff-giving-detail", gift.pk)
        self.assertEqual(self.client.patch(url, {"amount": "1"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(url, {"notes": "Thank-you letter sent"}, format="json").status_code, 200)
        self.assertEqual(self.client.post(self.url("staff-giving-void", gift.pk), {"reason": "x"}, format="json").status_code, 403)
        self.assertEqual(self.client.post(self.url("staff-giving-release", gift.pk), {"note": "x"}, format="json").status_code, 403)

    def test_the_payer_number_is_never_shown_in_full(self):
        self.as_treasurer()
        self.app_gift()
        row = self.client.get(self.url("staff-giving-list")).data["results"][0]
        self.assertEqual(row["payer_number"], "26097•••4567")
        self.assertNotIn("member_phone", row)
        self.assertNotIn("client_key", row)
        self.assertNotIn("receipt_token", row)

    def test_a_superuser_releases_a_held_gift_with_a_code(self):
        device = self.as_boss()
        gift = self.app_gift(status=Gift.HELD, hold_reason="Lipila collected K50, not K100.")
        url = self.url("staff-giving-release", gift.pk)
        self.assertEqual(self.client.post(url, {"note": "Checked", "code": "000000"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(url, {"code": current_code(device)}, format="json").status_code, 400)
        response = self.client.post(url, {"note": "Lipila shows K100", "code": current_code(device)}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        gift.refresh_from_db()
        self.assertEqual(gift.status, "received")
        self.assertIn("Lipila shows K100", gift.notes)

    def test_a_superuser_voids_an_app_gift_with_a_code_unless_it_was_paid_out(self):
        device = self.as_boss()
        gift = self.app_gift()
        url = self.url("staff-giving-void", gift.pk)
        self.assertEqual(self.client.post(url, {"reason": "Refunded", "code": "000000"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(url, {"reason": "Refunded", "code": current_code(device)}, format="json").status_code, 200)
        paid = self.app_gift()
        wallet = BranchWallet.objects.create(branch=self.alpha, network="airtel", number="260971234567", name_on_wallet="A",
                                             daily_limit=100, changed_at=timezone.now(), usable_from=timezone.now())
        payout = Payout.objects.create(branch=self.alpha, wallet=wallet, kind="daily", for_date=date(2026, 1, 1),
                                       reference="UPCZ-PO-x", account_number="260971234567", wallet_version=1,
                                       amount=Decimal("100"), status="paid")
        Gift.objects.filter(pk=paid.pk).update(payout=payout)
        response = self.client.post(self.url("staff-giving-void", paid.pk), {"reason": "x", "code": current_code(device)}, format="json")
        self.assertEqual(response.status_code, 400)


class ListAndSummaryTests(StaffGivingTestCase):
    def setUp(self):
        self.as_treasurer()
        today = timezone.localdate()
        self.app_gift("100", kind="tithe")
        self.app_gift("40", kind="offering")
        self.app_gift("60", kind="project", project=self.roof)
        self.app_gift("500", status=Gift.HELD)
        self.app_gift("30", status=Gift.PENDING)
        self.app_gift("999", branch=self.beta)
        old = Gift.objects.create(branch=self.alpha, amount=Decimal("70"), giving_type="offering", payment_method="cash",
                                  reference_number="H-OLD", source="staff", recorded_by=self.treasurer,
                                  received_at=timezone.now() - timedelta(days=400), member_name="Mary Banda")
        self.old_year = timezone.localtime(old.received_at).year
        self.today = today

    def test_the_summary_counts_only_received_money_of_this_branch(self):
        data = self.client.get(self.url("staff-giving-summary")).data
        month = data["totals"]["month"]
        self.assertEqual((month["total"], month["tithe"], month["offering"], month["project"]), ("200.00", "100.00", "40.00", "60.00"))
        self.assertEqual((month["app"], month["hand_entered"], month["count"]), ("200.00", "0.00", 3))
        self.assertEqual(data["waiting_payout"], "200.00")
        self.assertEqual(data["held"], {"count": 1, "amount": "500.00"})
        self.assertEqual(data["pending"], 1)
        self.assertEqual(data["projects"], [{"id": self.roof.pk, "title": "Roof", "given": "60.00"}])
        self.assertEqual(data["months"][-1]["total"], "200.00")
        self.assertIsNone(data["wallet"])

    def test_another_year(self):
        data = self.client.get(self.url("staff-giving-summary"), {"year": self.old_year}).data
        self.assertEqual(data["totals"]["year"]["total"], "70.00")
        self.assertEqual(self.client.get(self.url("staff-giving-summary"), {"year": "soon"}).status_code, 400)

    def test_the_list_filters(self):
        def refs(**params):
            return [row["reference_number"] for row in self.client.get(self.url("staff-giving-list"), params).data["results"]]
        self.assertEqual(len(refs()), 6)
        self.assertEqual(refs(source="staff"), ["H-OLD"])
        self.assertEqual(len(refs(status="held")), 1)
        self.assertEqual(len(refs(type="tithe")), 3)  # Received, held and pending tithes.
        self.assertEqual(refs(q="mary"), ["H-OLD"])
        self.assertEqual(len(refs(**{"from": str(self.today)})), 5)
        self.assertEqual(refs(to=str(self.today - timedelta(days=30))), ["H-OLD"])
        self.assertEqual(self.client.get(self.url("staff-giving-list"), {"status": "lost"}).status_code, 400)
        self.assertEqual(self.client.get(self.url("staff-giving-list"), {"from": "monday"}).status_code, 400)

    def test_the_export_is_a_csv_of_the_filtered_rows(self):
        response = self.client.get(self.url("staff-giving-export"), {"source": "staff"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "text/csv; charset=utf-8")
        text = response.content.decode("utf-8-sig")
        self.assertIn("H-OLD", text)
        self.assertNotIn("UPCZ-G-", text)
        self.assertNotIn("260971234567", text)
        self.assertRegex(response["Content-Disposition"], r'^attachment; filename="alpha-giving-\d{4}-\d\d-\d\d\.csv"$')


class PayoutViewTests(StaffGivingTestCase):
    def setUp(self):
        self.wallet = BranchWallet.objects.create(
            branch=self.alpha, network="airtel", number="260971234567", name_on_wallet="A", daily_limit=Decimal("20000"),
            changed_at=timezone.now(), usable_from=timezone.now(), verified_at=timezone.now())
        self.gift = self.app_gift("100")
        self.payout = Payout.objects.create(
            branch=self.alpha, wallet=self.wallet, kind="daily", for_date=timezone.localdate(), reference="UPCZ-PO-alpha-t",
            account_number="260971234567", wallet_version=1, gifts_total=Decimal("100"), amount=Decimal("100"),
            status="held", hold_reason="Lipila has no record of this payout.")
        Gift.objects.filter(pk=self.gift.pk).update(payout=self.payout)

    def test_a_treasurer_sees_the_branch_payouts(self):
        self.as_treasurer()
        rows = self.client.get(self.url("staff-payouts-list")).data["results"]
        self.assertEqual([(row["reference"], row["gift_count"]) for row in rows], [("UPCZ-PO-alpha-t", 1)])
        self.assertEqual(self.client.post(self.url("staff-payouts-settle", self.payout.pk),
                                          {"outcome": "paid", "note": "x"}, format="json").status_code, 403)

    def test_a_superuser_settles_a_held_payout_as_paid(self):
        device = self.as_boss()
        url = self.url("staff-payouts-settle", self.payout.pk)
        self.assertEqual(self.client.post(url, {"outcome": "paid", "note": "Seen in Lipila", "code": "000000"}, format="json").status_code, 400)
        response = self.client.post(url, {"outcome": "paid", "note": "Seen in Lipila", "code": current_code(device)}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.payout.refresh_from_db()
        self.assertEqual(self.payout.status, "paid")
        self.assertEqual(Gift.objects.get(pk=self.gift.pk).payout, self.payout)
        self.assertEqual(self.client.post(url, {"outcome": "paid", "note": "again", "code": current_code(device)}, format="json").status_code, 400)

    def test_settling_as_failed_frees_the_gifts_for_the_next_payout(self):
        device = self.as_boss()
        response = self.client.post(self.url("staff-payouts-settle", self.payout.pk),
                                    {"outcome": "failed", "note": "Not in Lipila", "code": current_code(device)}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(Payout.objects.get(pk=self.payout.pk).status, "failed")
        self.assertIsNone(Gift.objects.get(pk=self.gift.pk).payout)


class OverviewAndSwitchTests(StaffGivingTestCase):
    def test_superusers_see_every_branch(self):
        self.as_boss()
        self.app_gift("100")
        self.app_gift("50", branch=self.beta, status=Gift.HELD)
        data = self.client.get(reverse("staff-giving-overview")).data
        rows = {row["slug"]: row for row in data["branches"]}
        self.assertEqual((rows["alpha"]["month"], rows["alpha"]["waiting_payout"]), ("100.00", "100.00"))
        self.assertEqual(rows["beta"]["held"], 1)
        self.assertTrue(data["payouts_on"])
        self.assertTrue(data["payouts_allowed_by_server"])

    def test_turning_payouts_off_needs_no_code_but_on_needs_one(self):
        device = self.as_boss()
        url = reverse("staff-giving-overview")
        self.assertFalse(self.client.post(url, {"payouts_on": False}, format="json").data["payouts_on"])
        self.assertEqual(payouts.run_payouts(), {"enabled": False})
        self.assertEqual(self.client.post(url, {"payouts_on": True}, format="json").status_code, 400)
        self.assertEqual(self.client.post(url, {"payouts_on": "yes"}, format="json").status_code, 400)
        self.assertTrue(self.client.post(url, {"payouts_on": True, "code": current_code(device)}, format="json").data["payouts_on"])
        self.assertTrue(GivingSettings.current().payouts_on)
        self.assertEqual(StaffChange.objects.filter(section="giving", target="Payouts switch").count(), 2)

    @override_settings(OTP_TOTP_THROTTLE_FACTOR=60)
    def test_a_right_code_straight_after_a_wrong_one_is_told_to_wait(self):
        device = self.as_boss()
        url = reverse("staff-giving-overview")
        self.client.post(url, {"payouts_on": False}, format="json")
        wrong = self.client.post(url, {"payouts_on": True, "code": "000000"}, format="json")
        self.assertEqual(wrong.data["code"], ["That code isn't right."])
        right = self.client.post(url, {"payouts_on": True, "code": current_code(device)}, format="json")
        self.assertEqual((right.status_code, right.data["code"]), (400, ["Too many wrong codes. Wait a few seconds, then try again."]))
        self.assertFalse(GivingSettings.current().payouts_on)

    def test_a_treasurer_reads_and_clears_their_giving_notices(self):
        self.as_treasurer()
        Notification.objects.create(person=self.treasurer, kind="giving", text="Payout failed")
        Notification.objects.create(person=self.treasurer, kind="meeting_invited", text="Not giving")
        data = self.client.get(reverse("staff-giving-notices")).data
        self.assertEqual((data["unread"], [row["text"] for row in data["results"]]), (1, ["Payout failed"]))
        self.assertEqual(self.client.post(reverse("staff-giving-notices")).data["unread"], 0)
        self.assertEqual(self.client.get(reverse("staff-giving-notices")).data["unread"], 0)

    def test_the_summary_shows_the_wallet(self):
        self.as_treasurer()
        BranchWallet.objects.create(branch=self.alpha, network="airtel", number="260971234567", name_on_wallet="UPCZ Alpha",
                                    daily_limit=Decimal("20000"), changed_at=timezone.now(),
                                    usable_from=timezone.now() + timedelta(hours=5))
        with mock.patch("church_erp.finance.lipila.is_configured", return_value=True):
            wallet = self.client.get(self.url("staff-giving-summary")).data["wallet"]
        self.assertEqual((wallet["network"], wallet["status"]), ("Airtel Money", "Waiting for the K1 check"))
