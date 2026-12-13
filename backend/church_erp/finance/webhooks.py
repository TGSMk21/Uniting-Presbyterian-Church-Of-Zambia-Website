"""Checking that a webhook really came from Lipila.

Lipila signs webhooks the Standard Webhooks way: HMAC-SHA256 over
"{webhook-id}.{webhook-timestamp}.{raw body}" with the base64 secret from its
dashboard (Settings, Webhooks), sent as "v1,<base64 signature>" in the
webhook-signature header. Several signatures may be sent, separated by spaces.
"""
import base64
import binascii
import hashlib
import hmac
import time

TOLERANCE_SECONDS = 5 * 60


def _secret_bytes(secret):
    secret = secret.strip()
    if secret.startswith("whsec_"):
        secret = secret[len("whsec_"):]
    try:
        return base64.b64decode(secret, validate=True)
    except (binascii.Error, ValueError):
        return secret.encode()


def signature_for(secret, webhook_id, timestamp, body):
    signed = f"{webhook_id}.{timestamp}.".encode() + body
    digest = hmac.new(_secret_bytes(secret), signed, hashlib.sha256).digest()
    return "v1," + base64.b64encode(digest).decode()


def verify(secret, *, webhook_id, timestamp, signatures, body, now=None):
    """True only for a correctly signed webhook sent within the last five minutes."""
    if not (secret and webhook_id and timestamp and signatures):
        return False
    try:
        sent_at = int(timestamp)
    except ValueError:
        return False
    now = time.time() if now is None else now
    if abs(now - sent_at) > TOLERANCE_SECONDS:
        return False
    expected = signature_for(secret, webhook_id, timestamp, body)
    return any(
        hmac.compare_digest(expected.encode(), candidate.encode())
        for candidate in signatures.split()
    )
