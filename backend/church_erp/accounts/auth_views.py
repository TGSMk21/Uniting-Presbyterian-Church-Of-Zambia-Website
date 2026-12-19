"""Staff sign-in for the dashboard.

Sign-in, refresh and sign-out only answer the website's own server. Everyone
else gets a 404, so passwords can't be guessed against the API directly.
"""
import logging

from axes.handlers.proxy import AxesProxyHandler
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.signals import user_logged_in, user_login_failed
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import permissions, serializers
from rest_framework.exceptions import APIException, NotFound, Throttled
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenObtainSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenBlacklistView, TokenObtainPairView, TokenRefreshView

from church_erp.api.throttling import ClientAddressMixin
from church_erp.core.client_address import has_internal_secret

from . import passkeys, two_factor
from .models import Passkey, User
from church_erp.workspace.scopes import is_member

logger = logging.getLogger(__name__)


class FromWebsiteServer(permissions.BasePermission):
    def has_permission(self, request, view):
        if not has_internal_secret(request):
            raise NotFound()
        return True


class IsStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class LoginThrottle(ClientAddressMixin, SimpleRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def signed_in_response(request, user):
    # Tokens don't go through Django's login(), so report it here. This clears
    # earlier failed attempts and records the login.
    user_logged_in.send(sender=type(user), request=request._request, user=user)
    refresh = RefreshToken.for_user(user)
    return Response({"access": str(refresh.access_token), "refresh": str(refresh)})


class CredentialsSerializer(TokenObtainSerializer):
    """Checks the password only; the view decides what comes next."""
    token_class = RefreshToken


class LoginView(TokenObtainPairView):
    permission_classes = [FromWebsiteServer]
    throttle_classes = [LoginThrottle]
    serializer_class = CredentialsSerializer

    def get_serializer_context(self):
        # django-axes marks a lockout on Django's own request, for its middleware to answer.
        return {**super().get_serializer_context(), "request": self.request._request}

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(exc.args[0])
        user = serializer.user
        ways = two_factor.methods(user)
        if ways:
            return Response({
                "two_factor_required": True,
                "challenge": two_factor.make_challenge(user),
                # The first is the one they chose; the website offers the rest as
                # "Use another way". Recovery codes work whenever they have some.
                "methods": ways,
                "recovery_codes": two_factor.has_recovery_codes(user),
                "email_hint": two_factor.email_hint(user) if "email" in ways else "",
            })
        return signed_in_response(request, user)


class SecondStepRefused(APIException):
    status_code = 401


def challenged_user(request):
    user = two_factor.read_challenge(request.data.get("challenge", ""))
    if user is None:
        raise SecondStepRefused("Please sign in again.", code="challenge_invalid")
    return user


def check_lockout(request, user):
    credentials = {"username": user.get_username()}
    if not AxesProxyHandler.is_allowed(request._request, credentials):
        raise Throttled(detail="Too many attempts.")
    return credentials


def count_failure(request, user, credentials):
    # Counts towards the same lockout as a wrong password.
    user_login_failed.send(sender=type(user), credentials=credentials, request=request._request)


class LoginVerifyView(APIView):
    """The second step with a code: by email (method "email"), from the authenticator
    app, or a recovery code."""
    authentication_classes = []
    permission_classes = [FromWebsiteServer]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        user = challenged_user(request)
        credentials = check_lockout(request, user)
        method = "email" if request.data.get("method") == "email" else ""
        code = request.data.get("code", "")
        if two_factor.must_wait(user, code, method):
            # Right or wrong, a code isn't checked yet; saying it's wrong would mislead.
            return Response({"detail": two_factor.WAIT_MESSAGE, "wait": True}, status=429)
        if not two_factor.verify_code(user, code, method):
            count_failure(request, user, credentials)
            raise SecondStepRefused("That code isn't right.", code="code_invalid")
        return signed_in_response(request, user)


class EmailCodeWaitRefused(APIException):
    status_code = 429
    default_detail = "A code was sent less than a minute ago. Please check your email, or wait a minute and ask again."
    default_code = "email_code_wait"


class EmailNotSentRefused(APIException):
    status_code = 503
    default_detail = "The code couldn't be emailed just now. Please try again in a moment, or use another way."
    default_code = "email_not_sent"


class LoginEmailCodeView(APIView):
    """Email a code for the second step."""
    authentication_classes = []
    permission_classes = [FromWebsiteServer]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        user = challenged_user(request)
        check_lockout(request, user)
        if not two_factor.email_on(user):
            raise SecondStepRefused("Codes by email aren't on for this account. Please use another way.", code="email_off")
        send_code(user)
        return Response({"sent": True, "email_hint": two_factor.email_hint(user)})


def send_code(user):
    try:
        two_factor.send_email_code(user)
    except two_factor.EmailCodeWait:
        raise EmailCodeWaitRefused()
    except Exception:  # The email service; the reason is logged by the backend.
        logger.warning("A sign-in code couldn't be emailed.")
        raise EmailNotSentRefused()


class LoginPasskeyOptionsView(APIView):
    """What the browser needs to ask for a passkey."""
    authentication_classes = []
    permission_classes = [FromWebsiteServer]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        user = challenged_user(request)
        check_lockout(request, user)
        try:
            return Response({"options": passkeys.sign_in_options(user)})
        except passkeys.PasskeyRefused as refused:
            raise SecondStepRefused(str(refused), code="no_passkey")


class LoginPasskeyView(APIView):
    """The second step with a passkey."""
    authentication_classes = []
    permission_classes = [FromWebsiteServer]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        user = challenged_user(request)
        credentials = check_lockout(request, user)
        try:
            ok = passkeys.check_sign_in(user, request.data.get("credential"))
        except passkeys.PasskeyRefused:
            ok = False
        if not ok:
            count_failure(request, user, credentials)
            raise SecondStepRefused("That passkey couldn't be checked. Please try again, or use another way.", code="passkey_invalid")
        return signed_in_response(request, user)


class RefreshView(TokenRefreshView):
    permission_classes = [FromWebsiteServer]

    def post(self, request, *args, **kwargs):
        try:
            return super().post(request, *args, **kwargs)
        except User.DoesNotExist:
            # The account was deleted after this session began.
            raise InvalidToken("Please sign in again.")


class LogoutView(TokenBlacklistView):
    permission_classes = [FromWebsiteServer]


class MeView(APIView):
    permission_classes = [IsStaff]

    def get(self, request):
        # Here, not at the top: the posts code uses this module's IsStaff.
        from church_erp.content.social_posts import posts_scope

        user = request.user
        branch = user.branch
        return Response({
            "username": user.username,
            "name": user.get_full_name() or user.username,
            "role": user.role,
            "role_label": "Superuser" if user.is_superuser else user.get_role_display(),
            "branch": {"slug": branch.slug, "name": branch.name} if branch else None,
            "is_superuser": user.is_superuser,
            "must_change_password": user.must_change_password,
            "two_factor_enabled": two_factor.has_two_factor(user),
            "two_factor_methods": two_factor.methods(user),
            "must_set_up_two_factor": two_factor.must_set_up_two_factor(user),
            # Whether to offer the shared workspace (Task 8.1).
            "workspace_member": is_member(user),
            # Whose Facebook and WhatsApp posts they look after (docs/design/SOCIAL.md, T32).
            "posts": posts_scope(user),
        })


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["user"].check_password(value):
            raise serializers.ValidationError("That isn't your current password.")
        return value

    def validate_new_password(self, value):
        user = self.context["user"]
        if user.check_password(value):
            raise serializers.ValidationError("Choose a password different from your current one.")
        try:
            validate_password(value, user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value


class PasswordChangeView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        serializer = PasswordChangeSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user.set_password(serializer.validated_data["new_password"])
            user.must_change_password = False
            user.save(update_fields=["password", "must_change_password"])
            # Sign out everywhere else. Access tokens end with the old password
            # (CHECK_REVOKE_TOKEN); refresh tokens need blacklisting.
            two_factor.end_sessions(user)
        refresh = RefreshToken.for_user(user)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)})


class TwoFactorAlreadyOn(APIException):
    status_code = 409
    default_detail = "The authenticator app is already set up."
    default_code = "two_factor_already_on"


def tokens_if_newly_on(user, was_on):
    """Turning two-step login on ends the person's other sessions, which began without
    it; this one carries on with new tokens."""
    if was_on:
        return {}
    two_factor.end_sessions(user)
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class TwoFactorSetupView(APIView):
    """The authenticator app: the key to scan."""
    permission_classes = [IsStaff]

    def get(self, request):
        if two_factor.has_app(request.user):
            raise TwoFactorAlreadyOn()
        return Response(two_factor.setup_details(two_factor.pending_device(request.user)))


class TwoFactorConfirmView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        if two_factor.has_app(user):
            raise TwoFactorAlreadyOn()
        device = two_factor.pending_device(user)
        code = "".join(str(request.data.get("code", "")).split())
        if not device.verify_token(code):
            raise serializers.ValidationError({"code": ["That code isn't right. Please try the newest one."]})
        codes = two_factor.confirm_device(user, device)
        refresh = RefreshToken.for_user(user)
        return Response({
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "recovery_codes": codes,
        })


def two_step_status(user):
    ways = two_factor.methods(user)
    return {
        "on": bool(ways),
        "required": two_factor.requires_two_factor(user),
        "methods": ways,
        "preferred": ways[0] if ways else user.two_step_method,
        "email": {
            "address": user.email or "",
            "ready": bool(settings.EMAIL_CODES_READY),
            "on": two_factor.email_on(user),
            # Roles that need two-step login always have codes by email.
            "can_turn_off": not two_factor.requires_two_factor(user),
        },
        "app": two_factor.has_app(user),
        "passkeys": [
            {
                "id": p.pk, "name": p.name,
                "created_at": p.created_at.isoformat(),
                "last_used_at": p.last_used_at.isoformat() if p.last_used_at else None,
            }
            for p in Passkey.objects.filter(user=user)
        ],
        "recovery_codes_left": two_factor.recovery_codes_left(user),
    }


class PasswordCheck(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False)

    def validate_password(self, value):
        if not self.context["user"].check_password(value):
            raise serializers.ValidationError("That isn't your password.")
        return value


def check_password(request):
    PasswordCheck(data=request.data, context={"user": request.user}).is_valid(raise_exception=True)


class LastWayRefused(APIException):
    status_code = 409
    default_detail = "Your role needs two-step login, so keep at least one way to sign in."
    default_code = "last_way"


def refuse_if_last_way(user, losing):
    """Roles that need two-step login keep at least one way."""
    if two_factor.requires_two_factor(user) and [m for m in two_factor.methods(user) if m != losing] == []:
        raise LastWayRefused()


class TwoStepView(APIView):
    """The person's own two-step settings: which ways are on, and which comes first."""
    permission_classes = [IsStaff]

    def get(self, request):
        return Response(two_step_status(request.user))

    def patch(self, request):
        user = request.user
        method = request.data.get("preferred")
        if method not in dict(User.TWO_STEP_METHODS):
            raise serializers.ValidationError({"preferred": ["Choose a code by email, a passkey or the authenticator app."]})
        if method not in two_factor.methods(user):
            raise serializers.ValidationError({"preferred": ["Set that way up before choosing it."]})
        User.objects.filter(pk=user.pk).update(two_step_method=method)
        user.two_step_method = method
        return Response(two_step_status(user))


class TwoStepEmailView(APIView):
    """Turn codes by email on or off, for roles that don't need two-step login."""
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        on = request.data.get("on") is True
        if two_factor.requires_two_factor(user):
            raise serializers.ValidationError({"on": ["Your role needs two-step login, so codes by email stay on."]})
        if on and not two_factor.email_possible(user):
            message = ("Codes by email can't be sent yet. Please set up a passkey or the authenticator app instead."
                       if not settings.EMAIL_CODES_READY else
                       "Your account has no email address. Ask your branch's administrator to add one.")
            raise serializers.ValidationError({"on": [message]})
        if not on:
            check_password(request)
        was_on = two_factor.has_two_factor(user)
        User.objects.filter(pk=user.pk).update(email_codes=on)
        user.email_codes = on
        return Response({**two_step_status(user), **(tokens_if_newly_on(user, was_on) if on else {})})


class TwoStepEmailTestView(APIView):
    """Send a code to check the address works, before relying on it."""
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        if not two_factor.email_possible(user):
            raise serializers.ValidationError({"on": ["Codes by email can't be sent to this account."]})
        send_code(user)
        return Response({"sent": True, "email_hint": two_factor.email_hint(user)})


class TwoStepAppRemoveView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        check_password(request)
        if not two_factor.has_app(user):
            return Response(two_step_status(user))
        refuse_if_last_way(user, "app")
        two_factor.remove_app(user)
        return Response(two_step_status(user))


class PasskeyRefusedError(APIException):
    status_code = 400
    default_code = "passkey_refused"


class TwoStepPasskeyOptionsView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        try:
            return Response({"options": passkeys.add_options(request.user)})
        except passkeys.PasskeyRefused as refused:
            raise PasskeyRefusedError(str(refused))


class TwoStepPasskeysView(APIView):
    """Add a passkey. The first passkey or app comes with recovery codes."""
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        was_on = two_factor.has_two_factor(user)
        try:
            passkeys.add(user, request.data.get("credential"), request.data.get("name"))
        except passkeys.PasskeyRefused as refused:
            raise PasskeyRefusedError(str(refused))
        codes = None if two_factor.has_recovery_codes(user) else two_factor.new_recovery_codes(user)
        return Response({
            **two_step_status(user),
            **tokens_if_newly_on(user, was_on),
            "recovery_codes": codes,
        }, status=201)


class TwoStepPasskeyView(APIView):
    """Rename or remove one passkey."""
    permission_classes = [IsStaff]

    def get_passkey(self, request, pk):
        passkey = Passkey.objects.filter(user=request.user, pk=pk).first()
        if passkey is None:
            raise NotFound("That passkey isn't on your account.")
        return passkey

    def patch(self, request, pk):
        passkey = self.get_passkey(request, pk)
        passkey.name = passkeys.clean_name(request.data.get("name"))
        passkey.save(update_fields=["name"])
        return Response(two_step_status(request.user))

    def delete(self, request, pk):
        passkey = self.get_passkey(request, pk)
        check_password(request)
        user = request.user
        if Passkey.objects.filter(user=user).count() == 1:
            refuse_if_last_way(user, "passkey")
        two_factor.remove_passkey(user, passkey)
        return Response(two_step_status(user))


class TwoStepRecoveryCodesView(APIView):
    """New recovery codes; the old ones stop working."""
    permission_classes = [IsStaff]

    def post(self, request):
        user = request.user
        check_password(request)
        if not (two_factor.has_app(user) or two_factor.has_passkey(user)):
            raise serializers.ValidationError({"password": ["Recovery codes come with a passkey or the authenticator app. Set one up first."]})
        return Response({**two_step_status(user), "recovery_codes": two_factor.new_recovery_codes(user)})
