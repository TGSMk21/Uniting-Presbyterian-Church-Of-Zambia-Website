from django.core.exceptions import ValidationError
from django.utils import timezone
from django_otp.admin import OTPAdminAuthenticationForm, OTPAdminSite
from django_otp.plugins.otp_email.models import EmailDevice

from church_erp.accounts.two_factor import (
    EmailCodeWait, clean_code, device_for_code, email_hint, email_on, has_two_factor,
    requires_two_factor, send_email_code,
)


def waiting_email_code(user):
    """True while a code sent by email can still be used."""
    return EmailDevice.objects.filter(
        user=user, confirmed=True, token__isnull=False, valid_until__gt=timezone.now(),
    ).exists()


class StaffAdminLoginForm(OTPAdminAuthenticationForm):
    def clean_otp(self, user):
        if user is not None and not has_two_factor(user):
            if requires_two_factor(user):
                raise ValidationError(
                    "Your role needs two-step login. Sign in on the staff dashboard at "
                    "/dashboard to set it up, then come back here.",
                    code="two_factor_setup_required",
                )
            return
        if user is not None and self.data.get("send_email_code"):
            self._email_code(user)
        super().clean_otp(user)

    def _email_code(self, user):
        if not email_on(user):
            raise ValidationError("Codes by email aren't on for your account. Use your authenticator app or a recovery code.", code="email_off")
        try:
            send_email_code(user)
        except EmailCodeWait:
            raise ValidationError("A code was sent less than a minute ago. Please check your email.", code="email_wait")
        except Exception:
            raise ValidationError("The code couldn't be emailed just now. Please try again in a moment.", code="email_not_sent")
        # Stops the sign-in here, so they can come back with the code.
        raise ValidationError(
            f"We've emailed a code to {email_hint(user)}. Enter your password again, with the code.",
            code="email_sent",
        )

    def _verify_token(self, user, token, device=None):
        # People type one code; which device it's for comes from its format, and a
        # six-digit code is the emailed one while that is waiting.
        token = clean_code(token)
        method = "email" if token.isdigit() and len(token) == 6 and waiting_email_code(user) else ""
        device = device_for_code(user, token, method)
        if device is None:
            raise ValidationError(self.otp_error_messages["invalid_token"], code="invalid_token")
        return super()._verify_token(user, token, device)


class StaffAdminSite(OTPAdminSite):
    """The Django admin, with the same two-step rules as the dashboard. Passkeys work on
    the dashboard only; here it's a code by email, the app or a recovery code."""

    login_form = StaffAdminLoginForm
    login_template = "admin/staff_login.html"

    def __init__(self, name="admin"):
        super().__init__(name)

    def has_permission(self, request):
        user = request.user
        if not (user.is_active and user.is_staff):
            return False
        if user.is_verified():
            return True
        return not requires_two_factor(user) and not has_two_factor(user)
