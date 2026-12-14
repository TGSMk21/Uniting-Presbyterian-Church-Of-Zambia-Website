from decimal import Decimal
from io import StringIO
from unittest import mock

from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from church_erp.core.tests.helpers import make_branch
from church_erp.finance import lipila
from church_erp.finance.models import GivingRecord as Gift

SANDBOX = dict(LIPILA_API_KEY="Lsk_test", LIPILA_BASE_URL="https://api.lipila.dev", LIPILA_CALLBACK_URL="")


def run(*args):
    out = StringIO()
    call_command("lipila_sandbox_check", *args, stdout=out, stderr=StringIO())
    return out.getvalue()


@override_settings(**SANDBOX)
class SandboxCheckTests(TestCase):
    def setUp(self):
        make_branch("alpha")

    @override_settings(LIPILA_BASE_URL="https://blz.lipila.io")
    def test_it_never_runs_against_the_live_service(self):
        with mock.patch.object(lipila, "_send") as send:
            with self.assertRaisesMessage(CommandError, "only runs against Lipila's sandbox, not blz.lipila.io"):
                run("--phone", "0971234567", "--branch", "alpha")
        send.assert_not_called()

    @override_settings(LIPILA_API_KEY="")
    def test_it_needs_the_key(self):
        with self.assertRaisesMessage(CommandError, "LIPILA_API_KEY isn't set."):
            run("--phone", "0971234567", "--branch", "alpha")

    def test_a_gift_and_a_payout_are_followed_until_lipila_answers(self):
        statuses = iter([{"status": "Pending"}, {"status": "Successful", "amount": 1.03, "accountNumber": "260971234567",
                                                 "paymentType": "AirtelMoney", "externalId": "AM-1"}])

        def collection_status(reference):
            if "NEVER" in reference:
                raise lipila.LipilaNotFound("not found", 404)
            data = next(statuses)
            return {**data, "referenceId": reference}

        with mock.patch.object(lipila, "balance", return_value=Decimal("80.77")), \
                mock.patch.object(lipila, "start_collection", return_value={"status": "Pending"}), \
                mock.patch.object(lipila, "collection_status", side_effect=collection_status), \
                mock.patch.object(lipila, "start_disbursement", return_value={"status": "Pending"}) as payout, \
                mock.patch.object(lipila, "disbursement_status", return_value={"status": "Successful"}):
            out = run("--phone", "0971234567", "--branch", "alpha", "--payout-to", "0961234567", "--every", "0")
        self.assertIn("7/7 checks passed", out)
        self.assertIn("sandbox balance K80.77", out)
        self.assertIn("26097•••4567", out)
        self.assertNotIn("260971234567", out)
        self.assertNotIn("Lsk_test", out)
        gift = Gift.objects.get()
        self.assertEqual((gift.status, gift.external_id, gift.amount), (Gift.RECEIVED, "AM-1", Decimal("1.00")))
        self.assertEqual(payout.call_args.kwargs["amount"], Decimal("1"))

    def test_a_refused_key_fails_the_run(self):
        with mock.patch.object(lipila, "balance", side_effect=lipila.LipilaRefused("Invalid API key", 401)), \
                mock.patch.object(lipila, "collection_status", side_effect=lipila.LipilaRefused("Invalid API key", 401)), \
                mock.patch.object(lipila, "start_collection", side_effect=lipila.LipilaRefused("Invalid API key", 401)):
            with self.assertRaisesMessage(CommandError, "Some sandbox checks did not pass."):
                run("--phone", "0971234567", "--branch", "alpha", "--every", "0", "--wait", "0")
