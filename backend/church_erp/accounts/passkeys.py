"""Passkeys for two-step login (T37), with py_webauthn.

The website's browser code asks the phone or computer to make or use a passkey with the
options made here, and hands the answer back through the website's server. Only the
public key is kept. Passkeys belong to the website's address (settings.WEBAUTHN_RP_ID)."""
import json
import logging

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from webauthn import (
    generate_authentication_options, generate_registration_options, options_to_json,
    verify_authentication_response, verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria, AuthenticatorTransport, PublicKeyCredentialDescriptor,
    ResidentKeyRequirement, UserVerificationRequirement,
)

from . import two_factor
from .models import Passkey

logger = logging.getLogger(__name__)

MAX_PASSKEYS = 10
NAME_LENGTH = 60
KNOWN_TRANSPORTS = {t.value for t in AuthenticatorTransport}


class PasskeyRefused(Exception):
    """A full sentence for the person."""


def _descriptor(passkey):
    transports = [AuthenticatorTransport(t) for t in passkey.transports if t in KNOWN_TRANSPORTS]
    return PublicKeyCredentialDescriptor(id=bytes(passkey.credential_id), transports=transports or None)


def _as_dict(credential):
    if isinstance(credential, str):
        try:
            credential = json.loads(credential)
        except ValueError:
            raise PasskeyRefused("That passkey answer couldn't be read. Please try again.") from None
    if not isinstance(credential, dict):
        raise PasskeyRefused("That passkey answer couldn't be read. Please try again.")
    return credential


def add_options(user):
    """Options for making a new passkey, as JSON for the browser."""
    if Passkey.objects.filter(user=user).count() >= MAX_PASSKEYS:
        raise PasskeyRefused(f"You already have {MAX_PASSKEYS} passkeys. Remove one before adding another.")
    options = generate_registration_options(
        rp_id=settings.WEBAUTHN_RP_ID,
        rp_name=settings.WEBAUTHN_RP_NAME,
        user_id=two_factor.user_handle(user),
        user_name=user.username,
        user_display_name=user.get_full_name() or user.username,
        exclude_credentials=[_descriptor(p) for p in Passkey.objects.filter(user=user)],
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
    )
    two_factor.keep_challenge(user, "add", options.challenge)
    return json.loads(options_to_json(options))


def clean_name(name):
    name = " ".join(str(name or "").split())[:NAME_LENGTH]
    return name or "Passkey"


def add(user, credential, name):
    """Keep a new passkey. Returns it."""
    credential = _as_dict(credential)
    challenge = two_factor.take_challenge(user, "add")
    if challenge is None:
        raise PasskeyRefused("That took too long. Please try adding the passkey again.")
    try:
        verified = verify_registration_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.WEBAUTHN_RP_ID,
            expected_origin=settings.WEBAUTHN_ORIGINS,
            require_user_verification=False,
        )
    except (WebAuthnException, ValueError, KeyError, TypeError) as error:
        logger.info("A new passkey was refused: %s", type(error).__name__)
        raise PasskeyRefused("That passkey couldn't be added. Please try again.") from None
    if Passkey.objects.filter(credential_id=verified.credential_id).exists():
        raise PasskeyRefused("That passkey is already added.")
    transports = credential.get("response", {}).get("transports") or []
    with transaction.atomic():
        return Passkey.objects.create(
            user=user,
            name=clean_name(name),
            credential_id=verified.credential_id,
            public_key=verified.credential_public_key,
            sign_count=verified.sign_count,
            transports=[t for t in transports if t in KNOWN_TRANSPORTS],
        )


def sign_in_options(user):
    passkeys = list(Passkey.objects.filter(user=user))
    if not passkeys:
        raise PasskeyRefused("There's no passkey on this account. Please use another way.")
    options = generate_authentication_options(
        rp_id=settings.WEBAUTHN_RP_ID,
        allow_credentials=[_descriptor(p) for p in passkeys],
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    two_factor.keep_challenge(user, "sign_in", options.challenge)
    return json.loads(options_to_json(options))


def check_sign_in(user, credential):
    """True if the answer is a signature from one of this person's passkeys."""
    credential = _as_dict(credential)
    challenge = two_factor.take_challenge(user, "sign_in")
    if challenge is None:
        return False
    try:
        credential_id = base64url_to_bytes(str(credential.get("rawId") or credential.get("id") or ""))
    except (ValueError, TypeError):
        return False
    with transaction.atomic():
        passkey = Passkey.objects.select_for_update().filter(user=user, credential_id=credential_id).first()
        if passkey is None:
            return False
        try:
            verified = verify_authentication_response(
                credential=credential,
                expected_challenge=challenge,
                expected_rp_id=settings.WEBAUTHN_RP_ID,
                expected_origin=settings.WEBAUTHN_ORIGINS,
                credential_public_key=bytes(passkey.public_key),
                credential_current_sign_count=passkey.sign_count,
                require_user_verification=False,
            )
        except (WebAuthnException, ValueError, KeyError, TypeError) as error:
            logger.info("A passkey sign-in was refused: %s", type(error).__name__)
            return False
        passkey.sign_count = verified.new_sign_count
        passkey.last_used_at = timezone.now()
        passkey.save(update_fields=["sign_count", "last_used_at"])
    return True
