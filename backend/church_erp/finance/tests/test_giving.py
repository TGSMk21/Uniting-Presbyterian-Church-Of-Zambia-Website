"""Giving through the app: starting a gift, Lipila's webhook, the status checks
and every duplicate rule in docs/design/GIVING.md. Lipila is simulated."""
import base64
import json
import time
import uuid
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from church_erp.accounts.models import User
from church_erp.content.models import Project
from church_erp.core.tests.helpers import make_branch
from church_erp.finance import lipila, webhooks
from church_erp.finance.models import GivingRecord as Gift, LipilaWebhookEvent

SECRET = base64.b64encode(b"s" * 32).decode()
LIPILA = dict(
    LIPILA_API_KEY="Lsk_test", LIPILA_WEBHOOK_SECRET=SECRET, LIPILA_COLLECTION_FEE_RATE="0.025",
    LIPILA_CALLBACK_URL="", SYNC_TOKEN="task-token", APP_CORS_ORIGINS=["https://localhost"],
)
START = "church_erp.finance.lipila.start_collection"
STATUS = "church_erp.finance.lipila.collection_status"


def key():
    return uuid.uuid4().hex


@override_settings(**LIPILA)
class GivingTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.alpha = make_branch("alpha")
        cls.beta = make_branch("beta")
        cls.roof = Project.objects.create(branch=cls.alpha, title="Roof", status="ONGOING",
                                          description="d", start_date=date(2026, 1, 1))
        cls.beta_hall = Project.objects.create(branch=cls.beta, title="Hall", status="ONGOING",
                                               description="d", start_date=date(2026, 1, 1))

    def setUp(self):
        cache.clear()

    def give(self, lipila_answer=None, **fields):
        body = {"branch": "alpha", "giving_type": "tithe", "amount": "100", "phone": "0971234567", "key": key()}
        body.update(fields)
        patch = {"side_effect": lipila_answer} if isinstance(lipila_answer, Exception) else {
            "return_value": lipila_answer or {"status": "Pending"}}
        with mock.patch(START, **patch) as sent:
            response = self.client.post(reverse("app-giving"), body, format="json")
        return response, sent

    def gift(self, response):
        return Gift.objects.get(reference_number=response.data["reference"])

    def age(self, gift, minutes):
        Gift.objects.filter(pk=gift.pk).update(created_at=timezone.now() - timedelta(minutes=minutes))

    def webhook(self, data, webhook_id=None, secret=SECRET, timestamp=None):
        body = json.dumps(data).encode()
        webhook_id = webhook_id or f"msg_{uuid.uuid4().hex}"
        timestamp = str(int(time.time())) if timestamp is None else timestamp
        return self.client.generic(
            "POST", reverse("lipila-webhook"), body, content_type="application/json",
            HTTP_WEBHOOK_ID=webhook_id, HTTP_WEBHOOK_TIMESTAMP=timestamp,
            HTTP_WEBHOOK_SIGNATURE=webhooks.signature_for(secret, webhook_id, timestamp, body),
        )

    def success(self, gift, **extra):
        return {"referenceId": gift.reference_number, "status": "Successful", "amount": float(gift.total_charged),
                "currency": "ZMW", "accountNumber": gift.member_phone, "paymentType": "AirtelMoney",
                "externalId": "AM-123", "message": "Done", **extra}


class StartingAGiftTests(GivingTestCase):
    def test_giving_is_closed_until_the_key_is_set(self):
        with override_settings(LIPILA_API_KEY=""):
            self.assertFalse(self.client.get(reverse("app-giving")).data["open"])
            response, sent = self.give()
        self.assertEqual(response.status_code, 503)
        sent.assert_not_called()
        self.assertFalse(Gift.objects.exists())

    def test_the_app_is_told_the_fee_and_the_branch_projects(self):
        response = self.client.get(reverse("app-giving"), {"amount": "100", "branch": "alpha"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data["fee"], response.data["total"]), ("2.50", "102.50"))
        self.assertEqual(response.data["projects"], [{"id": self.roof.pk, "title": "Roof"}])
        self.assertEqual(self.client.get(reverse("app-giving"), {"amount": "0.5"}).status_code, 400)

    def test_a_gift_is_saved_as_pending_and_collected_once_with_the_fee_added(self):
        response, sent = self.give(name="Mary")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual((response.data["amount"], response.data["fee"], response.data["total"]), ("100.00", "2.50", "102.50"))
        gift = self.gift(response)
        self.assertEqual((gift.source, gift.member_phone, gift.member_name, gift.recorded_by), ("app", "260971234567", "Mary", None))
        sent.assert_called_once()
        self.assertEqual(sent.call_args.kwargs["reference"], gift.reference_number)
        self.assertEqual(sent.call_args.kwargs["amount"], Decimal("102.50"))
        self.assertTrue(sent.call_args.kwargs["callback_url"].endswith("/api/payments/lipila/webhook/"))
        self.assertIsNotNone(gift.collection_sent_at)
        self.assertGreaterEqual(len(response.data["token"]), 40)

    def test_the_same_key_twice_returns_the_first_gift_and_sends_nothing_again(self):
        first, _ = self.give(key="a" * 32)
        again, sent = self.give(key="a" * 32)
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.data["reference"], first.data["reference"])
        sent.assert_not_called()
        self.assertEqual(Gift.objects.count(), 1)

    def test_the_same_key_with_other_details_is_refused(self):
        self.give(key="b" * 32)
        response, sent = self.give(key="b" * 32, amount="200")
        self.assertEqual(response.status_code, 409)
        sent.assert_not_called()

    def test_the_same_gift_again_within_five_minutes_asks_first(self):
        self.give()
        response, sent = self.give()
        self.assertEqual(response.status_code, 409)
        self.assertTrue(response.data["repeat"])
        self.assertEqual(response.data["error"], "You gave K100.00 a few minutes ago. Give again?")
        sent.assert_not_called()
        response, sent = self.give(give_again=True)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Gift.objects.count(), 2)

    def test_a_different_amount_or_branch_is_not_a_repeat(self):
        self.give()
        self.assertEqual(self.give(amount="50")[0].status_code, 201)
        self.assertEqual(self.give(branch="beta")[0].status_code, 201)

    def test_one_number_can_start_only_a_few_gifts_an_hour(self):
        for amount in range(1, 6):
            self.assertEqual(self.give(amount=str(amount))[0].status_code, 201)
        response, sent = self.give(amount="6")
        self.assertEqual(response.status_code, 429)
        sent.assert_not_called()

    def test_one_device_can_start_only_so_many_gifts(self):
        with mock.patch("church_erp.finance.app_views.GivingStartThrottle.get_rate", return_value="2/hour"):
            self.give(phone="0971111111")
            self.give(phone="0972222222")
            response, sent = self.give(phone="0973333333")
        self.assertEqual(response.status_code, 429)
        sent.assert_not_called()

    def test_bad_details_are_refused_before_anything_is_sent(self):
        cases = [
            {"branch": "nowhere"},
            {"giving_type": "rent"},
            {"amount": "0.50"},
            {"amount": "10000.01"},
            {"amount": "10.005"},
            {"amount": "lots"},
            {"phone": "0211234567"},
            {"key": "short"},
            {"giving_type": "project"},
            {"giving_type": "project", "project": 0},
        ]
        for fields in cases:
            with self.subTest(fields=fields):
                response, sent = self.give(**fields)
                self.assertEqual(response.status_code, 400, response.data)
                sent.assert_not_called()
        response, sent = self.give(giving_type="project", project=self.beta_hall.pk)
        self.assertEqual(response.status_code, 400, "a project from another branch")
        self.assertFalse(Gift.objects.exists())

    def test_a_gift_to_a_project(self):
        response, _ = self.give(giving_type="project", project=self.roof.pk)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["project"], "Roof")

    def test_when_lipila_refuses_the_gift_fails_with_its_reason(self):
        response, _ = self.give(lipila.LipilaRefused("Invalid account number", 400))
        self.assertEqual(response.data["status"], "failed")
        self.assertEqual(response.data["reason"], "Invalid account number")

    def test_with_no_answer_from_lipila_the_gift_waits_and_is_never_sent_again(self):
        first, sent = self.give(lipila.LipilaUnavailable("timeout"), key="c" * 32)
        sent.assert_called_once()
        self.assertEqual(first.data["status"], "pending")
        again, sent = self.give(key="c" * 32)
        sent.assert_not_called()
        self.assertEqual(again.data["reference"], first.data["reference"])

    def test_the_app_may_post_only_to_the_giving_address(self):
        with mock.patch(START, return_value={"status": "Pending"}):
            allowed = self.client.post(reverse("app-giving"), {}, format="json", HTTP_ORIGIN="https://localhost")
        self.assertEqual(allowed.headers.get("Access-Control-Allow-Origin"), "https://localhost")
        other = self.client.post(reverse("access-request"), {}, format="json", HTTP_ORIGIN="https://localhost")
        self.assertNotIn("Access-Control-Allow-Origin", other.headers)


class WebhookTests(GivingTestCase):
    def setUp(self):
        super().setUp()
        self.pending = self.gift(self.give()[0])

    def test_a_successful_payment_is_received_with_the_network_details(self):
        response = self.webhook(self.success(self.pending))
        self.assertEqual(response.status_code, 200)
        gift = Gift.objects.get(pk=self.pending.pk)
        self.assertEqual((gift.status, gift.network, gift.external_id), ("received", "AirtelMoney", "AM-123"))
        self.assertIsNotNone(gift.received_at)

    def test_a_failed_payment_fails_with_lipila_reason(self):
        self.webhook({"referenceId": self.pending.reference_number, "status": "Failed", "message": "Insufficient funds"})
        gift = Gift.objects.get(pk=self.pending.pk)
        self.assertEqual((gift.status, gift.gateway_message), ("failed", "Insufficient funds"))

    def test_a_webhook_sent_again_is_acknowledged_and_applied_once(self):
        first = self.webhook(self.success(self.pending), webhook_id="msg_same")
        received_at = Gift.objects.get(pk=self.pending.pk).received_at
        again = self.webhook(self.success(self.pending), webhook_id="msg_same")
        self.assertEqual((first.status_code, again.status_code), (200, 200))
        self.assertTrue(again.json()["repeat"])
        self.assertEqual(LipilaWebhookEvent.objects.count(), 1)
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).received_at, received_at)

    def test_a_second_success_for_the_same_gift_changes_nothing(self):
        self.webhook(self.success(self.pending))
        received_at = Gift.objects.get(pk=self.pending.pk).received_at
        self.webhook(self.success(self.pending))
        gift = Gift.objects.get(pk=self.pending.pk)
        self.assertEqual((gift.status, gift.received_at), ("received", received_at))

    def test_a_different_amount_or_number_holds_the_gift_for_checking(self):
        for change in ({"amount": 50.0}, {"accountNumber": "260961234567"}, {"currency": "USD"}):
            with self.subTest(change=change):
                gift = self.gift(self.give(amount=str(len(change) + 10 + len(str(change))))[0])
                self.webhook(self.success(gift, **change))
                gift.refresh_from_db()
                self.assertEqual(gift.status, "held")
                self.assertTrue(gift.hold_reason)

    def test_a_late_success_wins_over_no_answer(self):
        Gift.objects.filter(pk=self.pending.pk).update(status="no_answer")
        self.webhook(self.success(self.pending))
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "received")

    def test_a_failure_after_a_success_holds_the_gift_rather_than_failing_it(self):
        self.webhook(self.success(self.pending))
        self.webhook({"referenceId": self.pending.reference_number, "status": "Failed"})
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "held")

    def test_forged_late_or_unsigned_webhooks_are_refused(self):
        data = self.success(self.pending)
        other = base64.b64encode(b"o" * 32).decode()
        self.assertEqual(self.webhook(data, secret=other).status_code, 401)
        self.assertEqual(self.webhook(data, timestamp=str(int(time.time()) - 600)).status_code, 401)
        unsigned = self.client.post(reverse("lipila-webhook"), data, format="json")
        self.assertEqual(unsigned.status_code, 401)
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "pending")
        self.assertFalse(LipilaWebhookEvent.objects.exists())

    def test_the_webhook_is_off_without_a_secret(self):
        with override_settings(LIPILA_WEBHOOK_SECRET=""):
            self.assertEqual(self.webhook(self.success(self.pending)).status_code, 404)

    def test_an_unknown_reference_is_kept_but_changes_nothing(self):
        response = self.webhook({"referenceId": "UPCZ-PO-alpha-2026-12-13", "status": "Successful"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(LipilaWebhookEvent.objects.filter(reference="UPCZ-PO-alpha-2026-12-13").exists())


class StatusCheckTests(GivingTestCase):
    def setUp(self):
        super().setUp()
        self.response = self.give()[0]
        self.pending = self.gift(self.response)

    def follow(self, lipila_answer):
        patch = {"side_effect": lipila_answer} if isinstance(lipila_answer, Exception) else {"return_value": lipila_answer}
        with mock.patch(STATUS, **patch) as asked:
            response = self.client.get(reverse("app-gift", args=[self.response.data["token"]]))
        return response, asked

    def run_check(self, lipila_answer):
        patch = {"side_effect": lipila_answer} if isinstance(lipila_answer, Exception) else {"return_value": lipila_answer}
        with mock.patch(STATUS, **patch) as asked:
            response = self.client.post(reverse("giving-check"), HTTP_X_SYNC_TOKEN="task-token")
        return response, asked

    def test_the_app_follows_its_gift_and_lipila_is_asked_if_the_webhook_is_slow(self):
        response, asked = self.follow({"status": "Pending"})
        asked.assert_not_called()  # Just started: wait for the webhook.
        self.age(self.pending, 1)
        response, asked = self.follow(self.success(self.pending))
        asked.assert_called_once_with(self.pending.reference_number)
        self.assertEqual(response.data["status"], "received")
        self.assertEqual(response.data["transaction_id"], "AM-123")
        response, asked = self.follow({})
        asked.assert_not_called()

    def test_lipila_is_asked_at_most_every_few_seconds(self):
        self.age(self.pending, 1)
        self.follow({"status": "Pending"})
        _, asked = self.follow({"status": "Pending"})
        asked.assert_not_called()

    def test_an_unknown_token_finds_nothing(self):
        response = self.client.get(reverse("app-gift", args=["not-a-token"]))
        self.assertEqual(response.status_code, 404)

    def test_the_task_needs_its_token(self):
        self.assertEqual(self.client.post(reverse("giving-check"), HTTP_X_SYNC_TOKEN="wrong").status_code, 403)

    def test_the_task_applies_lipila_answer(self):
        self.age(self.pending, 5)
        response, _ = self.run_check(self.success(self.pending))
        self.assertEqual(response.json()["received"], 1)
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "received")

    def test_a_gift_still_pending_after_thirty_minutes_becomes_no_answer(self):
        self.age(self.pending, 10)
        self.run_check({"status": "Pending"})
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "pending")
        self.age(self.pending, 31)
        response, _ = self.run_check({"status": "Pending"})
        self.assertEqual(response.json()["no_answer"], 1)
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "no_answer")

    def test_a_gift_lipila_never_heard_of_becomes_no_answer_not_failed(self):
        self.age(self.pending, 31)
        self.run_check(lipila.LipilaNotFound("", 404))
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "no_answer")

    def test_no_answer_gifts_are_checked_again_and_a_late_success_wins(self):
        self.age(self.pending, 60)
        Gift.objects.filter(pk=self.pending.pk).update(status="no_answer")
        self.run_check(self.success(self.pending))
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "received")

    def test_when_lipila_is_down_nothing_changes(self):
        self.age(self.pending, 45)
        response, _ = self.run_check(lipila.LipilaUnavailable("down"))
        self.assertEqual(response.json()["checked"], 1)
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, "pending")

    def test_finished_and_old_gifts_are_not_checked(self):
        Gift.objects.filter(pk=self.pending.pk).update(status="received")
        self.age(self.pending, 5)
        response, asked = self.run_check({})
        asked.assert_not_called()
        self.assertEqual(response.json()["checked"], 0)


class CancellingAGiftTests(GivingTestCase):
    def setUp(self):
        super().setUp()
        self.response = self.give()[0]
        self.pending = self.gift(self.response)

    def cancel(self, lipila_answer=None, token=None, **extra):
        url = reverse("app-gift-cancel", args=[token or self.response.data["token"]])
        patch = {"side_effect": lipila_answer} if isinstance(lipila_answer, Exception) else {
            "return_value": lipila_answer if lipila_answer is not None else {"status": "Pending"},
        }
        with mock.patch(STATUS, **patch) as asked:
            response = self.client.post(url, {}, format="json", **extra)
        return response, asked

    def test_a_pending_gift_can_be_cancelled_and_no_longer_blocks_a_repeat(self):
        response, asked = self.cancel({"status": "Pending"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "void")
        asked.assert_called_once_with(self.pending.reference_number)
        gift = Gift.objects.get(pk=self.pending.pk)
        self.assertEqual(gift.status, Gift.VOID)
        self.assertEqual(gift.void_reason, "Cancelled by the giver in the app.")
        again, _ = self.give()
        self.assertEqual(again.status_code, 201)

    def test_cancelling_a_gift_that_lipila_already_collected_keeps_it_received(self):
        response, asked = self.cancel(self.success(self.pending))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "received")
        asked.assert_called_once()
        gift = Gift.objects.get(pk=self.pending.pk)
        self.assertEqual((gift.status, gift.void_reason), (Gift.RECEIVED, ""))

    def test_cancelling_works_even_when_lipila_is_unavailable(self):
        response, _ = self.cancel(lipila.LipilaUnavailable("down"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "void")
        self.assertEqual(Gift.objects.get(pk=self.pending.pk).status, Gift.VOID)

    def test_cancelling_twice_or_cancelling_a_finished_gift_is_safe(self):
        first, _ = self.cancel({"status": "Pending"})
        second, asked = self.cancel({"status": "Pending"})
        self.assertEqual((first.status_code, second.status_code), (200, 200))
        self.assertEqual(second.data["status"], "void")
        asked.assert_not_called()

        paid_response = self.give(amount="50")[0]
        paid = self.gift(paid_response)
        self.webhook(self.success(paid))
        after, asked = self.cancel({"status": "Pending"}, token=paid_response.data["token"])
        self.assertEqual((after.status_code, after.data["status"]), (200, "received"))
        asked.assert_not_called()

    def test_a_late_success_after_cancelling_holds_the_gift_for_checking(self):
        self.cancel({"status": "Pending"})
        self.webhook(self.success(self.pending))
        gift = Gift.objects.get(pk=self.pending.pk)
        self.assertEqual(gift.status, Gift.HELD)
        self.assertIn("voided", gift.hold_reason)

    def test_cancelling_an_unknown_token_returns_404(self):
        response, asked = self.cancel(token="not-a-token")
        self.assertEqual(response.status_code, 404)
        asked.assert_not_called()

    def test_the_app_origin_may_cancel_its_own_gift(self):
        response, _ = self.cancel({"status": "Pending"}, HTTP_ORIGIN="https://localhost")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("Access-Control-Allow-Origin"), "https://localhost")



class StaffTests(GivingTestCase):
    def setUp(self):
        super().setUp()
        self.app_gift = self.gift(self.give()[0])
        self.finance = User.objects.create_user("fin", password="pw", is_staff=True, branch=self.alpha, role="finance_admin")
        self.client.force_authenticate(self.finance)

    def test_an_app_gift_can_only_be_noted_or_voided_by_staff(self):
        url = reverse("givingrecord-detail", args=[self.app_gift.pk])
        self.assertEqual(self.client.patch(url, {"amount": "1.00"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(url, {"status": "received"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(url, {"notes": "Checked"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(url, {"status": "void"}, format="json").status_code, 200)

    def test_staff_cannot_set_gateway_details_or_see_the_app_keys(self):
        response = self.client.post(reverse("givingrecord-list"), {
            "branch": self.alpha.pk, "amount": "20.00", "giving_type": "offering", "payment_method": "cash",
            "reference_number": "alpha-cash-1", "source": "app", "external_id": "fake", "status": "received",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        gift = Gift.objects.get(reference_number="alpha-cash-1")
        self.assertEqual((gift.source, gift.external_id, gift.recorded_by), ("staff", "", self.finance))
        listed = self.client.get(reverse("givingrecord-list")).data["results"]
        self.assertTrue(all("client_key" not in row and "receipt_token" not in row for row in listed))

    def test_hand_entered_giving_cannot_be_marked_pending(self):
        response = self.client.post(reverse("givingrecord-list"), {
            "branch": self.alpha.pk, "amount": "20.00", "giving_type": "offering", "payment_method": "cash",
            "reference_number": "alpha-cash-2", "status": "pending",
        }, format="json")
        self.assertEqual(response.status_code, 400)
