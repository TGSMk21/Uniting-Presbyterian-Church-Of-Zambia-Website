"""Connecting a branch's YouTube channel by signing in with Google (docs/design/STAFF-APP.md, T30).

1. On the dashboard, the branch's minister (or a national admin) presses Connect. `start` makes a
   single-use attempt and the address of Google's sign-in page.
2. They sign in with the Google account that manages the channel and allow UPCZ to manage its
   live streams. Google sends them back to the dashboard, which hands the answer to `finish`.
3. `finish` swaps the answer for Google's lasting permission (a refresh token), finds the
   channel, keeps the permission encrypted and records the channel on the branch, so its videos
   arrive in Sermons by themselves (content/youtube_sync.py).

Going live (T31) asks `access_token` for a short-lived token when it needs one. Google's
permission never leaves the server, and none of Google's answers are logged.
"""
import base64
import hashlib
import logging
import secrets
from dataclasses import dataclass
from datetime import timedelta
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import YouTubeConnectAttempt, YouTubeConnection
from .youtube_sync import API_BASE

logger = logging.getLogger(__name__)

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
# Managing the channel's live streams: creating a broadcast, starting and ending it.
SCOPE = "https://www.googleapis.com/auth/youtube"
ATTEMPT_LIFETIME = timedelta(minutes=15)
TIMEOUT_SECONDS = 15

# The words people see on the dashboard.
NOT_SET_UP = "Connecting YouTube isn't set up yet. The church's Google Cloud project is still to be made."
EXPIRED = "This sign-in has expired or was already used. Please start again from your branch's page."
NOT_YOURS = "This sign-in was started by someone else. Please start again from your branch's page."
DECLINED = "Google says permission wasn't given, so nothing was connected."
NO_LASTING_PERMISSION = (
    "Google didn't give lasting permission. Remove UPCZ from your Google account's third-party "
    "access, then connect again."
)
NO_YOUTUBE_PERMISSION = "Please tick the YouTube permission on Google's page. Without it UPCZ can't start a live service."
NO_CHANNEL = (
    "This Google account has no YouTube channel. Connect again and choose the branch's channel "
    "when Google asks which account to use."
)
GOOGLE_DOWN = "Google didn't answer. Please try again in a few minutes."


# Short names for each problem, so the dashboard shows its own words for them.
CODES = {
    NOT_SET_UP: "not_set_up", EXPIRED: "expired", NOT_YOURS: "not_yours", DECLINED: "declined",
    NO_LASTING_PERMISSION: "no_lasting_permission", NO_YOUTUBE_PERMISSION: "no_youtube_permission",
    NO_CHANNEL: "no_channel", GOOGLE_DOWN: "google_down",
}


class ConnectProblem(Exception):
    def __init__(self, message, status=400, branch=None, code=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.branch = branch
        self.code = code or CODES.get(message, "refused")


class NotConnected(Exception):
    """The branch has no working YouTube connection: someone connects it on the dashboard."""


def is_set_up():
    return bool(settings.GOOGLE_OAUTH_CLIENT_ID and settings.GOOGLE_OAUTH_CLIENT_SECRET)


def can_connect(user, branch):
    """The branch's minister (a Branch Admin of that branch) or a national admin."""
    if user.is_superuser:
        return True
    return user.role == "branch_admin" and user.branch_id == branch.pk


# --- Keeping Google's permission encrypted ---------------------------------------------------------

def _fernet():
    # A key of its own, made from the server's secret key, so no new secret needs looking after.
    # Changing DJANGO_SECRET_KEY means each branch connects again.
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"upcz youtube connection").derive(
        settings.SECRET_KEY.encode()
    )
    return Fernet(base64.urlsafe_b64encode(key))


def seal(token):
    return _fernet().encrypt(token.encode()).decode()


def unseal(sealed):
    try:
        return _fernet().decrypt(sealed.encode()).decode()
    except InvalidToken:
        raise NotConnected("The saved permission can't be read; connect again.")


# --- Starting -------------------------------------------------------------------------------------

def _hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def start(user, branch):
    """The address of Google's sign-in page for connecting `branch`'s channel."""
    if not is_set_up():
        raise ConnectProblem(NOT_SET_UP, status=503)
    # Old attempts aren't needed once they've expired.
    YouTubeConnectAttempt.objects.filter(expires_at__lt=timezone.now() - timedelta(days=1)).delete()
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)  # 86 characters, within PKCE's 43 to 128
    YouTubeConnectAttempt.objects.create(
        state_hash=_hash(state), code_verifier=verifier, branch=branch, user=user,
        expires_at=timezone.now() + ATTEMPT_LIFETIME,
    )
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    return AUTH_URL + "?" + urlencode({
        "client_id": settings.GOOGLE_OAUTH_CLIENT_ID,
        "redirect_uri": settings.YOUTUBE_CONNECT_RETURN_URL,
        "response_type": "code",
        "scope": SCOPE,
        # A lasting permission, asked for every time so Google always gives one.
        "access_type": "offline",
        "prompt": "consent select_account",
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    })


# --- Finishing ------------------------------------------------------------------------------------

def _attempt_for(user, state):
    """The attempt `state` belongs to, used up now so it can't be used twice."""
    if not isinstance(state, str) or not state or len(state) > 200:
        raise ConnectProblem(EXPIRED)
    with transaction.atomic():
        attempt = (YouTubeConnectAttempt.objects.select_for_update().select_related("branch")
                   .filter(state_hash=_hash(state)).first())
        if attempt is None or attempt.used_at or attempt.expires_at <= timezone.now():
            raise ConnectProblem(EXPIRED)
        if attempt.user_id != user.pk:
            raise ConnectProblem(NOT_YOURS, status=403)
        attempt.used_at = timezone.now()
        attempt.save(update_fields=["used_at"])
    if not can_connect(user, attempt.branch):
        raise ConnectProblem("You can't connect this branch's YouTube channel.", status=403, code="not_allowed")
    return attempt


def _google_reason(response):
    try:
        return str(response.json().get("error", ""))[:60]
    except ValueError:
        return ""


def _channel(client, access):
    response = client.get(f"{API_BASE}/channels", params={"part": "snippet", "mine": "true"},
                          headers={"Authorization": f"Bearer {access}"})
    response.raise_for_status()
    items = response.json().get("items") or []
    if not items:
        return None
    return items[0]["id"], (items[0].get("snippet") or {}).get("title", "")[:200]


def revoke(token, client):
    """Best effort: tell Google UPCZ no longer needs this permission."""
    try:
        client.post(REVOKE_URL, data={"token": token})
    except httpx.HTTPError as exc:
        logger.warning("Removing a YouTube permission failed: %s", exc.__class__.__name__)


def finish(user, state, code="", error="", client=None):
    """Connects the attempt's branch. Returns the YouTubeConnection; raises ConnectProblem."""
    attempt = _attempt_for(user, state)
    branch = attempt.branch
    if error or not code:
        raise ConnectProblem(DECLINED, branch=branch)
    if not is_set_up():
        raise ConnectProblem(NOT_SET_UP, status=503, branch=branch)
    owns_client = client is None
    client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        try:
            response = client.post(TOKEN_URL, data={
                "client_id": settings.GOOGLE_OAUTH_CLIENT_ID,
                "client_secret": settings.GOOGLE_OAUTH_CLIENT_SECRET,
                "code": str(code)[:2000],
                "code_verifier": attempt.code_verifier,
                "grant_type": "authorization_code",
                "redirect_uri": settings.YOUTUBE_CONNECT_RETURN_URL,
            })
        except httpx.HTTPError as exc:
            logger.warning("YouTube connect for %s: no answer from Google (%s)", branch.slug, exc.__class__.__name__)
            raise ConnectProblem(GOOGLE_DOWN, status=502, branch=branch)
        if response.status_code != 200:
            logger.warning("YouTube connect for %s: Google answered %s %s", branch.slug, response.status_code,
                           _google_reason(response))
            if response.status_code >= 500:
                raise ConnectProblem(GOOGLE_DOWN, status=502, branch=branch)
            raise ConnectProblem(EXPIRED, branch=branch)
        tokens = response.json()
        access, refresh = tokens.get("access_token"), tokens.get("refresh_token")
        scope = str(tokens.get("scope", ""))
        if not access:
            raise ConnectProblem(GOOGLE_DOWN, status=502, branch=branch)
        if SCOPE not in scope.split():
            if refresh:
                revoke(refresh, client)
            raise ConnectProblem(NO_YOUTUBE_PERMISSION, branch=branch)
        if not refresh:
            raise ConnectProblem(NO_LASTING_PERMISSION, branch=branch)
        try:
            found = _channel(client, access)
        except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
            logger.warning("YouTube connect for %s: channel lookup failed (%s)", branch.slug, exc.__class__.__name__)
            revoke(refresh, client)
            raise ConnectProblem(GOOGLE_DOWN, status=502, branch=branch)
        if found is None:
            revoke(refresh, client)
            raise ConnectProblem(NO_CHANNEL, branch=branch)
        channel_id, title = found

        elsewhere = YouTubeConnection.objects.filter(channel_id=channel_id).exclude(branch=branch).select_related("branch").first()
        if elsewhere:
            revoke(refresh, client)
            raise ConnectProblem(
                f"{title or 'This channel'} is already connected to {elsewhere.branch.name}. "
                "Each branch streams to its own channel.", status=409, branch=branch, code="taken",
            )
        old = YouTubeConnection.objects.filter(branch=branch).first()
        old_token = None
        if old:
            try:
                old_token = unseal(old.refresh_token)
            except NotConnected:
                pass
        with transaction.atomic():
            connection, _ = YouTubeConnection.objects.update_or_create(branch=branch, defaults={
                "channel_id": channel_id,
                "channel_title": title,
                "refresh_token": seal(refresh),
                "scope": scope[:500],
                "connected_by": user,
                "connected_by_name": (user.get_full_name() or user.get_username())[:150],
                "connected_at": timezone.now(),
                "broken_at": None,
            })
            # The sync then brings the channel's videos and finished live services into Sermons.
            if branch.youtube_channel_id != channel_id:
                branch.youtube_channel_id = channel_id
                branch.save(update_fields=["youtube_channel_id"])
        if old_token and old_token != refresh:
            revoke(old_token, client)
        return connection
    finally:
        if owns_client:
            client.close()


def disconnect(branch, client=None):
    """Forgets the permission and tells Google. The channel stays recorded, so the sync goes on."""
    connection = YouTubeConnection.objects.filter(branch=branch).first()
    if connection is None:
        return None
    owns_client = client is None
    client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        try:
            revoke(unseal(connection.refresh_token), client)
        except NotConnected:
            pass
    finally:
        if owns_client:
            client.close()
    connection.delete()
    return connection


# --- Using the connection (going live, T31) -------------------------------------------------------

@dataclass
class AccessToken:
    token: str
    expires_in: int


def access_token(branch, client=None):
    """A short-lived token for the branch's channel. Raises NotConnected if someone must connect again."""
    connection = YouTubeConnection.objects.filter(branch=branch).first()
    if connection is None or connection.broken_at:
        raise NotConnected("The branch's YouTube channel isn't connected.")
    if not is_set_up():
        raise NotConnected(NOT_SET_UP)
    refresh = unseal(connection.refresh_token)
    owns_client = client is None
    client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        response = client.post(TOKEN_URL, data={
            "client_id": settings.GOOGLE_OAUTH_CLIENT_ID,
            "client_secret": settings.GOOGLE_OAUTH_CLIENT_SECRET,
            "refresh_token": refresh,
            "grant_type": "refresh_token",
        })
    finally:
        if owns_client:
            client.close()
    if response.status_code == 400 and _google_reason(response) == "invalid_grant":
        # Removed by the channel's owner, or lapsed (unverified Google projects: after 7 days).
        connection.broken_at = timezone.now()
        connection.save(update_fields=["broken_at"])
        raise NotConnected("Google no longer accepts the branch's YouTube permission; connect again.")
    response.raise_for_status()
    data = response.json()
    return AccessToken(data["access_token"], int(data.get("expires_in", 3600)))
