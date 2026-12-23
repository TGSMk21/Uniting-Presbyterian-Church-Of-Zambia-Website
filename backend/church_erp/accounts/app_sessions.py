"""Staff sign-in for the app (docs/design/STAFF-APP.md).

The app never takes a password. The person signs in on the website as usual; the
website's server asks for a one-time pass, bound to a secret the app made (PKCE),
and hands it to the app. The app swaps it here for its own session: a 15-minute
access token and an opaque refresh secret kept in the phone's secure storage.
"""
import base64
import hashlib
import re
import secrets
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, serializers
from rest_framework.exceptions import APIException, NotFound
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken

from church_erp.api.throttling import ClientAddressMixin
from church_erp.content.page_content import NATIONAL, can_edit
from church_erp.content.youtube_live import go_live_branch, go_live_branches
from church_erp.core.models import Branch
from church_erp.workspace.scopes import is_member

from .authentication import is_active_staff
from .models import AppPass, AppSession

PASS_LIFETIME = timedelta(seconds=60)
SESSION_LIFETIME = timedelta(days=30)
# last_used_at is written at most this often, so each request doesn't write a row.
TOUCH_EVERY = timedelta(minutes=5)
SESSION_CLAIM = "app_session"
# RFC 7636: the challenge is the base64url SHA-256 of the verifier, 43 characters.
CHALLENGE = re.compile(r"^[A-Za-z0-9_-]{43}$")
VERIFIER = re.compile(r"^[A-Za-z0-9._~-]{43,128}$")


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def challenge_for(verifier):
    raw = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class SignInRefused(APIException):
    status_code = 401
    default_detail = "Please sign in again."
    default_code = "sign_in_again"


# --- Ending sessions ----------------------------------------------------------------

def end_sessions(user, reason):
    """End every app session of this person, now."""
    AppSession.objects.filter(user=user, ended_at__isnull=True).update(ended_at=timezone.now(), end_reason=reason)


def end_session(session, reason):
    if session.ended_at is None:
        session.ended_at = timezone.now()
        session.end_reason = reason
        session.save(update_fields=["ended_at", "end_reason"])


def live_session(session_id):
    """The session an app access token belongs to, if it may still be used."""
    now = timezone.now()
    session = (
        AppSession.objects.filter(pk=session_id, ended_at__isnull=True, expires_at__gt=now)
        .select_related("user").first()
    )
    if session and now - session.last_used_at > TOUCH_EVERY:
        AppSession.objects.filter(pk=session.pk).update(last_used_at=now, expires_at=now + SESSION_LIFETIME)
    return session


def access_for(session):
    access = AccessToken.for_user(session.user)
    access[SESSION_CLAIM] = session.pk
    return str(access)


# --- The website asks for a pass -----------------------------------------------------

class FromWebsiteServerStaff(permissions.BasePermission):
    """The website's own server, acting for a signed-in staff member."""

    def has_permission(self, request, view):
        from .auth_views import FromWebsiteServer, IsStaff
        FromWebsiteServer().has_permission(request, view)
        # A token from the app can't make passes: only a website session can.
        auth = getattr(request, "auth", None)
        if auth is not None and auth.get(SESSION_CLAIM) is not None:
            return False
        return IsStaff().has_permission(request, view)


class PassThrottle(UserRateThrottle):
    scope = "app_pass"


class AppPassView(APIView):
    permission_classes = [FromWebsiteServerStaff]
    throttle_classes = [PassThrottle]

    def post(self, request):
        challenge = str(request.data.get("challenge", ""))
        if not CHALLENGE.match(challenge):
            raise serializers.ValidationError({"challenge": ["This sign-in link isn't complete. Please start again from the app."]})
        one_time = secrets.token_urlsafe(32)
        AppPass.objects.create(
            user=request.user, pass_hash=digest(one_time), challenge=challenge,
            expires_at=timezone.now() + PASS_LIFETIME,
        )
        return Response({"pass": one_time, "expires_in": int(PASS_LIFETIME.total_seconds())}, status=201)


# --- The app swaps the pass for a session ------------------------------------------------

class AppSignInThrottle(ClientAddressMixin, SimpleRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": "app_sign_in", "ident": self.get_ident(request)}


def clean_device(value):
    name = " ".join(str(value or "").split())[:80]
    return name or "A phone"


def session_response(session, refresh, status=200):
    return Response({
        "access": access_for(session),
        "refresh": refresh,
        "expires_in": int(AccessToken.lifetime.total_seconds()),
    }, status=status)


class AppSessionStartView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AppSignInThrottle]

    def post(self, request):
        one_time = str(request.data.get("pass", ""))
        verifier = str(request.data.get("verifier", ""))
        if not one_time or not VERIFIER.match(verifier):
            raise SignInRefused()
        now = timezone.now()
        session = refresh = None
        # The refusals are raised after the transaction, so the pass stays used up.
        with transaction.atomic():
            found = AppPass.objects.select_for_update().filter(pass_hash=digest(one_time)).select_related("user").first()
            if found is None or found.used_at is not None or found.expires_at <= now:
                found = None
            else:
                # Used up whatever happens next, so a pass can't be tried twice.
                found.used_at = now
                found.save(update_fields=["used_at"])
                if secrets.compare_digest(challenge_for(verifier), found.challenge) and is_active_staff(found.user):
                    refresh = secrets.token_urlsafe(32)
                    session = AppSession.objects.create(
                        user=found.user, device_name=clean_device(request.data.get("device")),
                        refresh_hash=digest(refresh), last_used_at=now, expires_at=now + SESSION_LIFETIME,
                    )
        if session is None:
            raise SignInRefused()
        return session_response(session, refresh, status=201)


class AppSessionRefreshView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AppSignInThrottle]

    def post(self, request):
        refresh = str(request.data.get("refresh", ""))
        if not refresh:
            raise SignInRefused()
        hashed = digest(refresh)
        now = timezone.now()
        fresh = None
        with transaction.atomic():
            session = AppSession.objects.select_for_update().filter(refresh_hash=hashed).select_related("user").first()
            if session is None:
                # A secret already replaced: someone kept an old copy. End that session.
                stale = AppSession.objects.select_for_update().filter(previous_hash=hashed, ended_at__isnull=True).first()
                if stale is not None:
                    end_session(stale, "reused")
            elif session.ended_at is None and session.expires_at > now and is_active_staff(session.user):
                fresh = secrets.token_urlsafe(32)
                session.previous_hash = hashed
                session.refresh_hash = digest(fresh)
                session.last_used_at = now
                session.expires_at = now + SESSION_LIFETIME
                session.save(update_fields=["previous_hash", "refresh_hash", "last_used_at", "expires_at"])
        if fresh is None:
            raise SignInRefused()
        return session_response(session, fresh)


# --- Signed in on the app ------------------------------------------------------------------

class FromApp(permissions.BasePermission):
    """A staff member signed in on the app (not the website)."""

    def has_permission(self, request, view):
        auth = getattr(request, "auth", None)
        return bool(
            request.user and request.user.is_authenticated and request.user.is_staff
            and auth is not None and auth.get(SESSION_CLAIM) is not None
        )


def editable_branches(user):
    rows = Branch.objects.filter(is_active=True).order_by("name")
    if user.is_superuser:
        return list(rows)
    if user.branch_id and user.branch.is_active and can_edit(user, user.branch):
        return [user.branch]
    return []


class AppStaffMeView(APIView):
    permission_classes = [FromApp]

    def get(self, request):
        user = request.user
        branch = user.branch
        live = go_live_branch(user)
        live_list = go_live_branches(user)
        return Response({
            "name": user.get_full_name() or user.username,
            "first_name": user.first_name or user.get_full_name() or user.username,
            "role": user.role,
            "role_label": "Superuser" if user.is_superuser else user.get_role_display(),
            "branch": {"slug": branch.slug, "name": branch.name} if branch else None,
            # The branches whose notices, events, sermons and messages this person may manage,
            # and whether each has its YouTube channel linked, so sermons arrive by themselves.
            "content_branches": [
                {"slug": b.slug, "name": b.name, "youtube_linked": bool(b.youtube_channel_id)}
                for b in editable_branches(user)
            ],
            # The branch(es) this person may go live for on YouTube or Facebook (T31):
            # the branch's minister and media team, plus superusers across all active branches.
            "go_live": {"slug": live.slug, "name": live.name} if live else None,
            "go_live_branches": [{"slug": b.slug, "name": b.name} for b in live_list],
            # Whose Facebook and WhatsApp posts this person looks after (T33), and whether they
            # approve them: their branch, the national church, or every branch for a superuser.
            "post_branches": post_branches(user),
            # Whether this person uses the shared workspace: meetings, work and documents (T40).
            "workspace": is_member(user),
        })


def post_branches(user):
    from church_erp.content.social_posts import can_approve, can_write

    rows = []
    if can_write(user, None) or can_approve(user, None):
        rows.append({"slug": NATIONAL, "name": "The national church", "may_approve": can_approve(user, None)})
    branches = Branch.objects.filter(is_active=True).order_by("name") if user.is_superuser else (
        [user.branch] if user.branch_id and user.branch.is_active else [])
    for branch in branches:
        writes, approves = can_write(user, branch), can_approve(user, branch)
        if writes or approves:
            rows.append({"slug": branch.slug, "name": branch.name, "may_approve": approves})
    return rows


class AppSignOutView(APIView):
    permission_classes = [FromApp]

    def post(self, request):
        session = AppSession.objects.filter(pk=request.auth.get(SESSION_CLAIM), user=request.user).first()
        if session:
            end_session(session, "signed_out")
        return Response(status=204)


# --- The dashboard lists and ends a person's phones ------------------------------------------

class SessionRowSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppSession
        fields = ["id", "device_name", "created_at", "last_used_at"]


def visible_sessions(viewer, user_id=None):
    rows = AppSession.objects.filter(ended_at__isnull=True, expires_at__gt=timezone.now())
    if user_id is None:
        return rows.filter(user=viewer)
    if not viewer.is_superuser:
        raise NotFound()
    return rows.filter(user_id=user_id)


class WebsiteAppSessionsView(APIView):
    permission_classes = [FromWebsiteServerStaff]

    def get(self, request):
        user_id = request.query_params.get("user")
        rows = visible_sessions(request.user, int(user_id) if user_id and user_id.isdigit() else None)
        return Response(SessionRowSerializer(rows, many=True).data)


class WebsiteAppSessionEndView(APIView):
    permission_classes = [FromWebsiteServerStaff]

    def delete(self, request, pk):
        rows = AppSession.objects.filter(pk=pk, ended_at__isnull=True)
        if not request.user.is_superuser:
            rows = rows.filter(user=request.user)
        session = rows.first()
        if session is None:
            raise NotFound()
        end_session(session, "ended")
        return Response(status=204)
