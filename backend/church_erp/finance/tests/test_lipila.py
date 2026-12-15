"""The Lipila client, webhook signatures, numbers and fees (docs/design/GIVING.md)."""
import base64
import time
from decimal import Decimal
from unittest import mock

import httpx
from django.test import SimpleTestCase, override_settings

from church_erp.finance import lipila, webhooks
from church_erp.finance.giving import fee_for, normalise_phone

SECRET = base64.b64encode(b"k" * 32).decode()


def answer(status_code, body=None):
    return httpx.Response(status_code, json=body if body is not None else {},
                          request=httpx.Request("GET", "https://api.lipila.dev"))


@override_settings(LIPILA_API_KEY="Lsk_test", LIPILA_BASE_URL="https://api.lipila.dev/")
class ClientTests(SimpleTestCase):
    def test_a_collection_sends_the_key_the_reference_and_the_total(self):
        with mock.patch("church_erp.finance.lipila.httpx.request", return_value=answer(200, {"status": "Pending"})) as sent:
            lipila.start_collection(reference="UPCZ-G-1", amount=Decimal("102.50"), phone="260971234567",
                                    narration="UPCZ Alpha: Tithe", callback_url="https://x.test/hook/")
        method, url = sent.call_args.args
        kwargs = sent.call_args.kwargs
        self.assertEqual((method, url), ("POST", "https://api.lipila.dev/api/v1/collections/mobile-money"))
        self.assertEqual(kwargs["headers"]["x-api-key"], "Lsk_test")
        self.assertEqual(kwargs["headers"]["callbackUrl"], "https://x.test/hook/")
        self.assertEqual(kwargs["json"], {
            "referenceId": "UPCZ-G-1", "amount": 102.5, "narration": "UPCZ Alpha: Tithe",
            "accountNumber": "260971234567", "currency": "ZMW",
        })

    def test_only_requests_with_a_body_say_they_carry_json(self):
        """Lipila answers 400 to a GET that claims a JSON body but has none (found in the sandbox)."""
        sent = []

        def lipila_like(method, url, **kwargs):
            request = httpx.Request(method, url, headers=kwargs.get("headers"), params=kwargs.get("params"),
                                    json=kwargs.get("json"))
            sent.append(request)
            if request.headers.get("content-type") and not request.content:
                return answer(400, {"message": "One or more errors occurred!"})
            return answer(200, {"status": "Pending", "data": {"balance": 1}})

        with mock.patch("church_erp.finance.lipila.httpx.request", side_effect=lipila_like):
            lipila.balance()
            lipila.collection_status("UPCZ-G-1")
            lipila.disbursement_status("UPCZ-PO-a-2026-12-15")
            lipila.start_collection(reference="UPCZ-G-1", amount=Decimal("1"), phone="260971234567", narration="x")
            lipila.start_disbursement(reference="UPCZ-PV-a", amount=Decimal("1"), phone="260971234567", narration="x")
        gets = [r for r in sent if r.method == "GET"]
        posts = [r for r in sent if r.method == "POST"]
        self.assertEqual((len(gets), len(posts)), (3, 2))
        self.assertTrue(all("content-type" not in r.headers for r in gets))
        self.assertTrue(all(r.headers["content-type"] == "application/json" for r in posts))
        self.assertTrue(all(r.headers["x-api-key"] == "Lsk_test" for r in sent))

    def test_the_status_check_asks_about_the_same_reference(self):
        with mock.patch("church_erp.finance.lipila.httpx.request", return_value=answer(200, {"status": "Successful"})) as sent:
            self.assertEqual(lipila.collection_status("UPCZ-G-1")["status"], "Successful")
        self.assertEqual(sent.call_args.kwargs["params"], {"referenceId": "UPCZ-G-1"})

    def test_a_refusal_a_missing_reference_and_no_answer_are_told_apart(self):
        cases = [
            (answer(400, {"message": "Invalid number"}), lipila.LipilaRefused),
            (answer(404), lipila.LipilaNotFound),
            (answer(502), lipila.LipilaUnavailable),
            (httpx.ReadTimeout("slow"), lipila.LipilaUnavailable),
        ]
        for result, error in cases:
            with self.subTest(error=error.__name__):
                patch = {"side_effect": result} if isinstance(result, Exception) else {"return_value": result}
                with mock.patch("church_erp.finance.lipila.httpx.request", **patch):
                    with self.assertRaises(error) as raised:
                        lipila.collection_status("UPCZ-G-1")
                if error is lipila.LipilaRefused:
                    self.assertEqual(raised.exception.message, "Invalid number")


class SignatureTests(SimpleTestCase):
    body = b'{"referenceId":"UPCZ-G-1","status":"Successful"}'

    def sign(self, secret=SECRET, webhook_id="msg_1", timestamp=None, body=None):
        timestamp = str(int(time.time())) if timestamp is None else timestamp
        return dict(webhook_id=webhook_id, timestamp=timestamp,
                    signatures=webhooks.signature_for(secret, webhook_id, timestamp, body or self.body))

    def test_a_correct_signature_is_accepted(self):
        self.assertTrue(webhooks.verify(SECRET, body=self.body, **self.sign()))
        self.assertTrue(webhooks.verify("whsec_" + SECRET, body=self.body, **self.sign()))

    def test_one_of_several_signatures_is_enough(self):
        signed = self.sign()
        signed["signatures"] = "v1,bm90IGl0 " + signed["signatures"]
        self.assertTrue(webhooks.verify(SECRET, body=self.body, **signed))

    def test_a_wrong_secret_a_changed_body_or_an_old_time_is_refused(self):
        other = base64.b64encode(b"x" * 32).decode()
        self.assertFalse(webhooks.verify(SECRET, body=self.body, **self.sign(secret=other)))
        self.assertFalse(webhooks.verify(SECRET, body=self.body + b" ", **self.sign()))
        old = str(int(time.time()) - 6 * 60)
        self.assertFalse(webhooks.verify(SECRET, body=self.body, **self.sign(timestamp=old)))
        self.assertFalse(webhooks.verify(SECRET, body=self.body, **self.sign(timestamp="soon")))
        self.assertFalse(webhooks.verify(SECRET, body=self.body, webhook_id="msg_1", timestamp="1", signatures=""))

    def test_the_id_is_part_of_what_is_signed(self):
        signed = self.sign()
        signed["webhook_id"] = "msg_2"
        self.assertFalse(webhooks.verify(SECRET, body=self.body, **signed))


class NumberAndFeeTests(SimpleTestCase):
    def test_zambian_numbers_are_written_the_way_lipila_wants(self):
        for raw in ("0971234567", "+260 97 123 4567", "260971234567", "971234567", "0761234567", "0551234567"):
            with self.subTest(raw=raw):
                self.assertRegex(normalise_phone(raw), r"^260[579]\d{8}$")
        for raw in ("", "12345", "0211234567", "+44 7700 900123", "09712345678", "abc"):
            with self.subTest(raw=raw):
                self.assertEqual(normalise_phone(raw), "")

    @override_settings(LIPILA_COLLECTION_FEE_RATE="0.025")
    def test_the_fee_is_added_and_rounded_up_to_the_ngwee(self):
        self.assertEqual(fee_for(Decimal("100.00")), (Decimal("2.50"), Decimal("102.50")))
        self.assertEqual(fee_for(Decimal("1.00")), (Decimal("0.03"), Decimal("1.03")))
        self.assertEqual(fee_for(Decimal("33.33")), (Decimal("0.84"), Decimal("34.17")))
