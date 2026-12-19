"""Django email through Resend's HTTP API (T37).

SMTP ports are often closed on hosting like Render, so this posts each message to
https://api.resend.com/emails instead. The key comes from RESEND_API_KEY in Render. A
message's words are never logged: sign-in codes go this way."""
import logging

import httpx
from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend

logger = logging.getLogger(__name__)

URL = "https://api.resend.com/emails"
TIMEOUT = httpx.Timeout(15.0, connect=8.0)


class EmailBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        sent = 0
        for message in email_messages:
            if self._send(message):
                sent += 1
        return sent

    def _send(self, message):
        body = {
            "from": message.from_email or settings.DEFAULT_FROM_EMAIL,
            "to": list(message.to),
            "subject": message.subject,
            "text": message.body,
        }
        for content, mimetype in getattr(message, "alternatives", []):
            if mimetype == "text/html":
                body["html"] = content
        if message.cc:
            body["cc"] = list(message.cc)
        if message.bcc:
            body["bcc"] = list(message.bcc)
        if message.reply_to:
            body["reply_to"] = list(message.reply_to)
        try:
            response = httpx.post(
                URL, json=body, timeout=TIMEOUT,
                headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            )
        except httpx.HTTPError as error:
            logger.warning("Resend couldn't be reached: %s", type(error).__name__)
            if not self.fail_silently:
                raise EmailNotSent("The email couldn't be sent. Please try again in a moment.") from None
            return False
        if response.status_code >= 300:
            # Resend's answer names the problem (an unverified domain, a wrong key)
            # without repeating the message.
            logger.warning("Resend refused an email (%s): %s", response.status_code, response.text[:300])
            if not self.fail_silently:
                raise EmailNotSent("The email couldn't be sent. Please try again in a moment.")
            return False
        return True


class EmailNotSent(Exception):
    pass
