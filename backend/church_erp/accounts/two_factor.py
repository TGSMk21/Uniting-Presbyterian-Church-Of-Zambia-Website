"""Two-step login (T37): a code by email (the default), a passkey or an authenticator
app, plus one-time recovery codes. See docs/tasks/T37-two-step-choices.md."""
import base64
import hashlib
from datetime import timedelta
from io import BytesIO

import qrcode
from django.conf import settings
from django.core import signing
from django.db import transaction
from django.utils import timezone
from django_otp.plugins.otp_email.models import EmailDevice
from django_otp.plugins.otp_static.models import StaticDevice, StaticToken
from django_otp.plugins.otp_totp.models import TOTPDevice
from qrcode.image.svg import SvgPathImage
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .models import Passkey, PasskeyChallenge, User

# Long enough to wait for an email to arrive.
CHALLENGE_MAX_AGE = 10 * 60  # seconds
CHALLENGE_SALT = "church_erp.accounts.two_factor"
REQUIRED_ROLES = {"super_admin", "branch_admin", "finance_admin"}
RECOVERY_CODE_COUNT = 10


def requires_two_factor(user):
    return settings.REQUIRE_TWO_FACTOR and (user.is_superuser or user.role in REQUIRED_ROLES)


def email_possible(user):
    """Codes by email can be sent to this person: the server can send email and the
    account has an address."""
    return bool(settings.EMAIL_CODES_READY and (user.email or "").strip())


def has_app(user):
    return TOTPDevice.objects.filter(user=user, confirmed=True).exists()


def has_passkey(user):
    return Passkey.objects.filter(user=user).exists()


def email_on(user):
    return email_possible(user) and (user.email_codes or requires_two_factor(user))


METHOD_ORDER = ("email", "passkey", "app")


def methods(user):
    """The ways this person can finish signing in, the one they chose first."""
    ways = [m for m in METHOD_ORDER if (
        (m == "email" and email_on(user))
        or (m == "passkey" and has_passkey(user))
        or (m == "app" and has_app(user))
    )]
    if user.two_step_method in ways:
        ways.remove(user.two_step_method)
        ways.insert(0, user.two_step_method)
    return ways


def has_two_factor(user):
    return bool(methods(user))


def must_set_up_two_factor(user):
    return requires_two_factor(user) and not has_two_factor(user)


def has_recovery_codes(user):
    return StaticToken.objects.filter(device__user=user, device__confirmed=True).exists()


def recovery_codes_left(user):
    return StaticToken.objects.filter(device__user=user, device__confirmed=True).count()


def email_hint(user):
    """t•••@gmail.com: enough to recognise, not enough to copy."""
    address = (user.email or "").strip()
    name, _, domain = address.partition("@")
    if not name or not domain:
        return ""
    return f"{name[0]}•••@{domain}"


def make_challenge(user):
    """Proof that this person got past the password step a moment ago."""
    return signing.dumps({"u": user.pk, "h": user.get_session_auth_hash()}, salt=CHALLENGE_SALT)


def read_challenge(challenge):
    """The active staff user a challenge belongs to, or None. A password change voids it."""
    try:
        data = signing.loads(str(challenge), salt=CHALLENGE_SALT, max_age=CHALLENGE_MAX_AGE)
        user = User.objects.get(pk=data["u"], is_active=True, is_staff=True)
    except (signing.BadSignature, User.DoesNotExist, KeyError, TypeError):
        return None
    return user if signing.constant_time_compare(data["h"], user.get_session_auth_hash()) else None


def clean_code(code):
    return "".join(str(code).split()).lower()


def device_for_code(user, code, method=""):
    """Which device a code is for. Six digits are from the app unless the person said the
    code came by email; anything else is a recovery code. Trying more than one would
    count a miss against each and slow them all down."""
    cleaned = clean_code(code)
    if method == "email":
        if not email_on(user):
            return None
        return EmailDevice.objects.select_for_update().filter(user=user, confirmed=True).first()
    model = TOTPDevice if cleaned.isdigit() and len(cleaned) == 6 else StaticDevice
    return model.objects.select_for_update().filter(user=user, confirmed=True).first()


WAIT_MESSAGE = "Too many wrong codes. Wait a few seconds, then try again."


def must_wait(user, code, method=""):
    """True while wrong guesses are still being slowed down. A code tried then is refused
    whether or not it is right, so the person should be told to wait, not that it's wrong."""
    with transaction.atomic():
        device = device_for_code(user, code, method)
        return device is not None and not device.verify_is_allowed()[0]


def verify_code(user, code, method=""):
    """Check a code by email, an app code or a recovery code. Each works once; wrong
    guesses get slowed down."""
    code = clean_code(code)
    if not code:
        return False
    with transaction.atomic():
        device = device_for_code(user, code, method)
        return device is not None and device.verify_token(code)


# --- Codes by email ---

class EmailCodeWait(Exception):
    """A code went a moment ago; another can't go yet."""


def email_device(user):
    device, _ = EmailDevice.objects.get_or_create(
        user=user, defaults={"name": "Codes by email", "confirmed": True},
    )
    return device


def send_email_code(user):
    """Email a new code. Raises EmailCodeWait if one went less than a minute ago, and
    the backend's error if the email couldn't be sent."""
    with transaction.atomic():
        device = EmailDevice.objects.select_for_update().filter(pk=email_device(user).pk).get()
        allowed, _ = device.generate_is_allowed()
        if not allowed:
            raise EmailCodeWait()
        device._deliver_token({})


def pending_device(user):
    """The device being set up. Reloading the page keeps the same key."""
    device = TOTPDevice.objects.filter(user=user, confirmed=False).first()
    return device or TOTPDevice.objects.create(user=user, name="Authenticator app", confirmed=False)


def setup_details(device):
    image = qrcode.make(device.config_url, image_factory=SvgPathImage, box_size=10, border=2)
    buffer = BytesIO()
    image.save(buffer)
    return {
        "key": base64.b32encode(device.bin_key).decode(),
        "otpauth_url": device.config_url,
        "qr_code": "data:image/svg+xml;base64," + base64.b64encode(buffer.getvalue()).decode(),
    }


def end_sessions(user):
    """Refresh tokens stop working now; access tokens run out within 15 minutes.
    The app's sessions end now too."""
    from .app_sessions import end_sessions as end_app_sessions
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)
    end_app_sessions(user, "password")


def new_recovery_codes(user):
    """Replace the recovery codes. Returns them; they are shown only once."""
    with transaction.atomic():
        StaticDevice.objects.filter(user=user).delete()
        recovery = StaticDevice.objects.create(user=user, name="Recovery codes", confirmed=True)
        codes = [StaticToken.random_token() for _ in range(RECOVERY_CODE_COUNT)]
        StaticToken.objects.bulk_create(StaticToken(device=recovery, token=code) for code in codes)
    return codes


def confirm_device(user, device):
    """Turn on the authenticator app. Returns new recovery codes, shown only once."""
    with transaction.atomic():
        device.confirmed = True
        device.save(update_fields=["confirmed"])
        codes = new_recovery_codes(user)
        end_sessions(user)
    return codes


def reset_two_factor(user):
    """For a lost phone: they set it up again at their next sign-in. Codes by email
    still work for roles that need two-step login."""
    with transaction.atomic():
        TOTPDevice.objects.filter(user=user).delete()
        StaticDevice.objects.filter(user=user).delete()
        EmailDevice.objects.filter(user=user).delete()
        Passkey.objects.filter(user=user).delete()
        PasskeyChallenge.objects.filter(user=user).delete()
        User.objects.filter(pk=user.pk).update(two_step_method="email", email_codes=False)
        user.two_step_method, user.email_codes = "email", False
        end_sessions(user)


def remove_app(user):
    with transaction.atomic():
        TOTPDevice.objects.filter(user=user).delete()
        _drop_recovery_codes_if_unneeded(user)


def remove_passkey(user, passkey):
    with transaction.atomic():
        passkey.delete()
        _drop_recovery_codes_if_unneeded(user)


def _drop_recovery_codes_if_unneeded(user):
    # Recovery codes are for losing a phone or security key. With neither left, they go.
    if not has_app(user) and not has_passkey(user):
        StaticDevice.objects.filter(user=user).delete()


# --- Passkeys ---

PASSKEY_CHALLENGE_AGE = timedelta(minutes=5)


def user_handle(user):
    """The passkey's name for this account: stable, and says nothing about the person."""
    return hashlib.sha256(f"upcz-staff:{user.pk}".encode()).digest()


def keep_challenge(user, purpose, challenge):
    with transaction.atomic():
        PasskeyChallenge.objects.filter(user=user, purpose=purpose).delete()
        PasskeyChallenge.objects.filter(expires_at__lt=timezone.now()).delete()
        PasskeyChallenge.objects.create(
            user=user, purpose=purpose, challenge=challenge,
            expires_at=timezone.now() + PASSKEY_CHALLENGE_AGE,
        )


def take_challenge(user, purpose):
    """The waiting challenge, which can then not be used again; None if there isn't one."""
    with transaction.atomic():
        row = (PasskeyChallenge.objects.select_for_update()
               .filter(user=user, purpose=purpose, expires_at__gt=timezone.now()).first())
        if row is None:
            return None
        challenge = bytes(row.challenge)
        PasskeyChallenge.objects.filter(user=user, purpose=purpose).delete()
    return challenge
