"""A small client for Lipila, the Mobile Money gateway (docs/design/GIVING.md).

The key is read from settings.LIPILA_API_KEY and is never logged. The payer's
number is not logged either.

Two kinds of failure, kept apart on purpose:
- LipilaRefused: Lipila answered and said no. Safe to tell the payer.
- LipilaUnavailable: no clear answer (a timeout, a dropped connection, a 5xx).
  The collection may or may not have started, so it is never sent again: the
  status check asks Lipila about the same reference instead.
"""
import logging
from decimal import Decimal

import httpx
from django.conf import settings

logger = logging.getLogger(__name__)

TIMEOUT = httpx.Timeout(20.0, connect=10.0)


class LipilaError(Exception):
    def __init__(self, message="", status_code=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class LipilaRefused(LipilaError):
    """Lipila answered with a 4xx."""


class LipilaNotFound(LipilaRefused):
    """Lipila has no transaction with that reference."""


class LipilaUnavailable(LipilaError):
    """No clear answer from Lipila."""


def is_configured():
    return bool(settings.LIPILA_API_KEY)


def _headers(extra=None):
    # No Content-Type here: httpx adds it to requests with a JSON body. Lipila
    # refuses a GET that claims a JSON body but has none (400), which broke
    # every status and balance check until the sandbox run found it.
    headers = {
        "accept": "application/json",
        "x-api-key": settings.LIPILA_API_KEY,
    }
    headers.update(extra or {})
    return headers


def _url(path):
    return settings.LIPILA_BASE_URL.rstrip("/") + path


def _message(response):
    try:
        body = response.json()
    except ValueError:
        return ""
    if isinstance(body, dict):
        for key in ("message", "detail", "error", "title"):
            if isinstance(body.get(key), str):
                return body[key][:300]
    return ""


def _send(method, path, **kwargs):
    try:
        response = httpx.request(method, _url(path), timeout=TIMEOUT, **kwargs)
    except httpx.HTTPError as error:
        logger.warning("Lipila %s %s gave no answer: %s", method, path, type(error).__name__)
        raise LipilaUnavailable("Lipila did not answer") from error
    if response.status_code == 404:
        raise LipilaNotFound(_message(response), 404)
    if 400 <= response.status_code < 500:
        logger.warning("Lipila %s %s refused with %s", method, path, response.status_code)
        raise LipilaRefused(_message(response), response.status_code)
    if response.status_code >= 500:
        logger.warning("Lipila %s %s failed with %s", method, path, response.status_code)
        raise LipilaUnavailable(_message(response), response.status_code)
    try:
        body = response.json()
    except ValueError as error:
        raise LipilaUnavailable("Lipila sent an answer that could not be read") from error
    return body if isinstance(body, dict) else {}


def _amount(value):
    # Lipila takes a number; two decimal places are exact enough for kwacha.
    return float(Decimal(value).quantize(Decimal("0.01")))


def start_collection(*, reference, amount, phone, narration, callback_url=""):
    """Ask Lipila to collect `amount` from `phone` (260xxxxxxxxx). The payer
    then sees their network's PIN prompt."""
    extra = {"callbackUrl": callback_url} if callback_url else None
    return _send("POST", "/api/v1/collections/mobile-money", headers=_headers(extra), json={
        "referenceId": reference,
        "amount": _amount(amount),
        "narration": narration[:100],
        "accountNumber": phone,
        "currency": "ZMW",
    })


def collection_status(reference):
    """Lipila's record of a collection: its "status" is "Successful", "Failed" or still pending."""
    return _send(
        "GET", "/api/v1/collections/check-status",
        headers=_headers(), params={"referenceId": reference},
    )


def start_disbursement(*, reference, amount, phone, narration, callback_url=""):
    """Ask Lipila to send `amount` from the church's Lipila wallet to `phone`."""
    extra = {"callbackUrl": callback_url} if callback_url else None
    return _send("POST", "/api/v1/disbursements/mobile-money", headers=_headers(extra), json={
        "referenceId": reference,
        "amount": _amount(amount),
        "narration": narration[:100],
        "accountNumber": phone,
        "currency": "ZMW",
    })


def disbursement_status(reference):
    """Lipila's record of a payout: its "status" is "Successful", "Failed" or still pending."""
    return _send(
        "GET", "/api/v1/disbursements/check-status",
        headers=_headers(), params={"referenceId": reference},
    )


def balance():
    """The church's Lipila wallet balance, in kwacha."""
    body = _send("GET", "/api/v1/merchants/balance", headers=_headers())
    data = body.get("data") if isinstance(body.get("data"), dict) else {}
    try:
        return Decimal(str(data["balance"])).quantize(Decimal("0.01"))
    except (KeyError, ArithmeticError, ValueError) as error:
        raise LipilaUnavailable("Lipila's balance could not be read") from error
