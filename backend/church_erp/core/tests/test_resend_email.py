"""Email through Resend's HTTP API (T37)."""
from unittest.mock import patch

import httpx
from django.core.mail import EmailMultiAlternatives, send_mail
from django.test import SimpleTestCase, override_settings

from church_erp.core.resend_email import URL, EmailNotSent

BACKEND = "church_erp.core.resend_email.EmailBackend"


def answer(status, text="{}"):
    return httpx.Response(status, text=text, request=httpx.Request("POST", URL))


@override_settings(EMAIL_BACKEND=BACKEND, RESEND_API_KEY="re_test_key", DEFAULT_FROM_EMAIL="UPCZ <sign-in@example.org>")
class ResendEmailTests(SimpleTestCase):
    def test_a_message_goes_to_resend(self):
        with patch("httpx.post", return_value=answer(200)) as post:
            self.assertEqual(send_mail("123456 is your code", "Your code is 123456.", None, ["a@example.org"]), 1)
        url = post.call_args.args[0]
        body = post.call_args.kwargs["json"]
        self.assertEqual(url, "https://api.resend.com/emails")
        self.assertEqual(post.call_args.kwargs["headers"], {"Authorization": "Bearer re_test_key"})
        self.assertEqual(body, {
            "from": "UPCZ <sign-in@example.org>", "to": ["a@example.org"],
            "subject": "123456 is your code", "text": "Your code is 123456.",
        })

    def test_html_goes_too(self):
        message = EmailMultiAlternatives("Hi", "Plain", "x@example.org", ["a@example.org"])
        message.attach_alternative("<p>Plain</p>", "text/html")
        with patch("httpx.post", return_value=answer(200)) as post:
            message.send()
        self.assertEqual(post.call_args.kwargs["json"]["html"], "<p>Plain</p>")

    def test_a_refusal_raises_and_never_logs_the_words(self):
        with patch("httpx.post", return_value=answer(403, '{"message":"The domain is not verified."}')), \
                self.assertLogs("church_erp.core.resend_email", level="WARNING") as logs:
            with self.assertRaises(EmailNotSent):
                send_mail("654321 is your code", "Your code is 654321.", None, ["a@example.org"])
        self.assertIn("domain is not verified", logs.output[0])
        self.assertFalse(any("654321" in line for line in logs.output))

    def test_no_connection_raises(self):
        with patch("httpx.post", side_effect=httpx.ConnectError("no")), self.assertLogs("church_erp.core.resend_email"):
            with self.assertRaises(EmailNotSent):
                send_mail("s", "b", None, ["a@example.org"])

    def test_quietly_when_asked(self):
        with patch("httpx.post", return_value=answer(500)), self.assertLogs("church_erp.core.resend_email"):
            self.assertEqual(send_mail("s", "b", None, ["a@example.org"], fail_silently=True), 0)
