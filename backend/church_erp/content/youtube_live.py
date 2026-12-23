"""Going live on a branch's YouTube channel from the app (docs/design/STAFF-APP.md, T31).

The server holds Google's permission for the branch's channel (T30). When someone starts a live
service, the server asks YouTube for a broadcast and a stream that works for that broadcast only,
joins them, and gives the phone the stream's address. YouTube shows the broadcast as soon as the
phone's picture arrives (auto start). Ending tells YouTube the service is over, then deletes the
stream, so its key stops working. The key is never kept here.

Who may go live: the branch's minister (a Branch Admin of that branch) and the people the minister
or a national admin has switched "May go live" on for, on their own branch only.
"""
import logging
import secrets
from dataclasses import dataclass

import httpx
from django.db import IntegrityError, transaction
from django.utils import timezone

from . import live_facebook, youtube_connect
from .models import LiveBroadcast, YouTubeConnection
from .youtube_sync import API_BASE

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 15
TITLE_MAX = 100
PRIVACY = ("public", "unlisted")
DESTINATIONS = ("youtube", "facebook", "both")

NOT_ALLOWED = "Only the branch's minister and the people they name for its media team can go live."
NOT_CONNECTED = (
    "The branch's YouTube channel isn't connected yet. The minister connects it on the website: "
    "Branch content, Details and YouTube."
)
CONNECT_AGAIN = (
    "Google no longer accepts the branch's YouTube permission. The minister connects the channel "
    "again on the website: Branch content, Details and YouTube."
)
LIVE_NOT_ENABLED = (
    "Live streaming isn't switched on for the branch's YouTube channel yet. The channel's owner "
    "switches it on at youtube.com/features. The first time can take up to 24 hours."
)
NO_PERMISSION = (
    "YouTube says the Google account that connected the channel can't start live services on it. "
    "The minister connects the channel again with the account that owns it."
)
DAILY_LIMIT = "YouTube's limit for today has been reached. Please try again tomorrow."
GOOGLE_DOWN = "YouTube didn't answer. Please try again in a moment."
REFUSED = "YouTube couldn't start the live service. Please try again in a moment."
ENDED = "This live service has already ended."
END_NOT_HEARD = "YouTube didn't hear that the service ended. Please try again."


class LiveProblem(Exception):
    def __init__(self, message, status, code, current=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code
        self.current = current


@dataclass
class Ingest:
    """Where the phone sends the picture and sound. The address holds the stream's key."""
    url: str


def can_go_live(user, branch):
    if not user.is_active:
        return False
    if user.is_superuser:
        return True
    if user.branch_id != branch.pk:
        return False
    return user.role == "branch_admin" or user.may_go_live


def can_end(user, branch):
    """Also a national admin, to tidy up a service a phone left running."""
    return can_go_live(user, branch) or user.is_superuser


def go_live_branches(user):
    """Active branches this person may go live for."""
    if not user.is_active:
        return []
    if user.is_superuser:
        from church_erp.core.models import Branch
        return list(Branch.objects.filter(is_active=True).order_by("name"))
    branch = user.branch
    if branch is None or not branch.is_active or not can_go_live(user, branch):
        return []
    return [branch]


def go_live_branch(user):
    """The default branch this person may go live for, or None."""
    branch = user.branch
    if branch is not None and branch.is_active and can_go_live(user, branch):
        return branch
    branches = go_live_branches(user)
    return branches[0] if branches else None


def open_broadcast(branch):
    return LiveBroadcast.objects.filter(branch=branch, ended_at__isnull=True).first()


def clean_title(value):
    title = " ".join(str(value or "").split())
    if not title:
        return None, "Please give the service a title."
    if len(title) > TITLE_MAX:
        return None, f"Please keep the title to {TITLE_MAX} characters."
    if "<" in title or ">" in title:
        return None, "YouTube doesn't allow < or > in a title."
    return title, None


# --- Talking to YouTube ----------------------------------------------------------------------

def _reason(response):
    try:
        errors = response.json().get("error", {}).get("errors") or [{}]
        return errors[0].get("reason", "")
    except ValueError:
        return ""


def _problem_for(response):
    reason = _reason(response)
    logger.warning("YouTube live answered %s (%s)", response.status_code, reason or "no reason")
    if reason == "liveStreamingNotEnabled":
        return LiveProblem(LIVE_NOT_ENABLED, 409, "live_not_enabled")
    if reason in ("quotaExceeded", "rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded"):
        return LiveProblem(DAILY_LIMIT, 503, "daily_limit")
    if response.status_code in (401, 403):
        return LiveProblem(NO_PERMISSION, 409, "no_permission")
    if response.status_code >= 500:
        return LiveProblem(GOOGLE_DOWN, 502, "google_down")
    return LiveProblem(REFUSED, 502, "refused")


class YouTube:
    """The few YouTube addresses going live uses, with the branch's short-lived token."""

    def __init__(self, branch, client=None):
        self.owns_client = client is None
        self.client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
        connection = YouTubeConnection.objects.filter(branch=branch).first()
        if connection is None:
            self.close()
            raise LiveProblem(NOT_CONNECTED, 409, "not_connected")
        if connection.broken_at:
            self.close()
            raise LiveProblem(CONNECT_AGAIN, 409, "connect_again")
        if not youtube_connect.is_set_up():
            self.close()
            raise LiveProblem(youtube_connect.NOT_SET_UP, 503, "not_set_up")
        try:
            token = youtube_connect.access_token(branch, client=self.client)
        except youtube_connect.NotConnected:
            self.close()
            raise LiveProblem(CONNECT_AGAIN, 409, "connect_again")
        except httpx.HTTPError:
            self.close()
            raise LiveProblem(GOOGLE_DOWN, 502, "google_down")
        self.headers = {"Authorization": f"Bearer {token.token}"}

    def close(self):
        if self.owns_client:
            self.client.close()

    def call(self, method, path, params, body=None):
        try:
            response = self.client.request(
                method, f"{API_BASE}/{path}", params=params, json=body, headers=self.headers,
            )
        except httpx.HTTPError:
            raise LiveProblem(GOOGLE_DOWN, 502, "google_down")
        if response.status_code >= 400:
            raise _problem_for(response)
        return response.json() if response.content else {}

    def quietly(self, method, path, params):
        """For tidying up: a failure is logged, not raised."""
        try:
            self.call(method, path, params)
        except LiveProblem as problem:
            logger.warning("Tidying up on YouTube failed: %s %s (%s)", method, path, problem.code)

    def ingest(self, stream_id):
        data = self.call("GET", "liveStreams", {"part": "cdn", "id": stream_id})
        items = data.get("items") or []
        if not items:
            raise LiveProblem(ENDED, 410, "ended")
        return _ingest_of(items[0])


def _ingest_of(stream):
    info = stream.get("cdn", {}).get("ingestionInfo", {})
    # The encrypted address where YouTube offers one, so the key doesn't cross the network in the clear.
    address = (info.get("rtmpsIngestionAddress") or info.get("ingestionAddress") or "").rstrip("/")
    name = info.get("streamName", "")
    if not address or not name:
        raise LiveProblem(REFUSED, 502, "refused")
    return Ingest(f"{address}/{name}")


def _description(branch):
    return f"A live service from {branch.name}, Uniting Presbyterian Church in Zambia."


# --- Starting, continuing and ending -----------------------------------------------------------

def _already_live(broadcast):
    when = timezone.localtime(broadcast.started_at).strftime("%H:%M")
    who = broadcast.started_by_name or "someone"
    return LiveProblem(
        f"A live service is already running for this branch, started by {who} at {when}. "
        "Continue it from this phone, or end it first.",
        409, "already_live", current=broadcast,
    )


def _start_youtube_resources(youtube, branch, title, privacy, made):
    now = timezone.now()
    broadcast = youtube.call("POST", "liveBroadcasts", {"part": "snippet,status,contentDetails"}, {
        "snippet": {
            "title": title,
            "description": _description(branch),
            "scheduledStartTime": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False},
        "contentDetails": {
            # Shown as soon as the phone's picture arrives, without a separate "go live" step.
            "enableAutoStart": True,
            # Not ended by YouTube a minute after the picture stops: the phone keeps trying
            # for two minutes when the signal drops, and ending is the person's choice.
            "enableAutoStop": False,
            "enableDvr": True,
            "recordFromStart": True,
            "latencyPreference": "normal",
            "monitorStream": {"enableMonitorStream": False},
        },
    })
    made["broadcast"] = broadcast["id"]
    stream = youtube.call("POST", "liveStreams", {"part": "snippet,cdn,contentDetails"}, {
        "snippet": {"title": f"UPCZ {branch.name} {timezone.localtime(now):%Y-%m-%d %H:%M}"},
        "cdn": {"ingestionType": "rtmp", "resolution": "variable", "frameRate": "variable"},
        # A key for this service only.
        "contentDetails": {"isReusable": False},
    })
    made["stream"] = stream["id"]
    ingest = _ingest_of(stream)
    youtube.call("POST", "liveBroadcasts/bind", {
        "id": made["broadcast"], "part": "id,contentDetails", "streamId": made["stream"],
    })
    return ingest


def start(user, branch, title, privacy, destination="youtube", client=None):
    """A new live service on YouTube, Facebook, or both via the relay server.
    Returns (LiveBroadcast, Ingest)."""
    if not can_go_live(user, branch):
        raise LiveProblem(NOT_ALLOWED, 403, "not_allowed")
    current = open_broadcast(branch)
    if current is not None:
        raise _already_live(current)
    if destination == "both" and not live_facebook.relay_is_set_up():
        raise LiveProblem(live_facebook.RELAY_NOT_SET_UP, 503, "relay_not_set_up")

    youtube = YouTube(branch, client) if destination in ("youtube", "both") else None
    made_yt = {}
    fb_live = None
    relay_session_id = ""
    relay_opened = False
    committed = False
    try:
        yt_ingest = None
        if youtube is not None:
            yt_ingest = _start_youtube_resources(youtube, branch, title, privacy, made_yt)
        if destination in ("facebook", "both"):
            fb_live = live_facebook.start_facebook_live(branch, title, privacy, client=client)

        if destination == "both":
            relay_session_id = f"upcz-{branch.slug}-{secrets.token_hex(6)}"
            ingest = live_facebook.open_relay_session(
                relay_session_id,
                [
                    {"name": "youtube", "url": yt_ingest.url},
                    {"name": "facebook", "url": fb_live.ingest_url},
                ],
                client=client,
            )
            relay_opened = True
        elif destination == "facebook":
            ingest = Ingest(fb_live.ingest_url)
        else:
            ingest = yt_ingest

        try:
            with transaction.atomic():
                row = LiveBroadcast.objects.create(
                    branch=branch,
                    destination=destination,
                    broadcast_id=made_yt.get("broadcast"),
                    stream_id=made_yt.get("stream", ""),
                    facebook_video_id=fb_live.video_id if fb_live else "",
                    facebook_watch_url=fb_live.watch_url if fb_live else "",
                    relay_session_id=relay_session_id,
                    title=title,
                    privacy=privacy,
                    started_by=user,
                    started_by_name=user.get_full_name() or user.username,
                )
        except IntegrityError:
            # Someone else started one at the same moment: theirs stands.
            current = open_broadcast(branch)
            if current is None:
                raise
            raise _already_live(current)
        committed = True
        return row, ingest
    finally:
        # Anything made for a service that didn't start is removed or ended cleanly.
        if not committed:
            if relay_opened:
                live_facebook.close_relay_session(relay_session_id, client=client)
            if fb_live is not None:
                live_facebook.end_facebook_live(branch, fb_live.video_id, client=client, quiet=True)
            if youtube is not None:
                if "broadcast" in made_yt:
                    youtube.quietly("DELETE", "liveBroadcasts", {"id": made_yt["broadcast"]})
                if "stream" in made_yt:
                    youtube.quietly("DELETE", "liveStreams", {"id": made_yt["stream"]})
        if youtube is not None:
            youtube.close()


def resume(user, broadcast, client=None):
    """The stream's address again, for a phone continuing a live service (after the app restarted,
    or on another phone)."""
    if not can_go_live(user, broadcast.branch):
        raise LiveProblem(NOT_ALLOWED, 403, "not_allowed")
    if broadcast.ended_at:
        raise LiveProblem(ENDED, 410, "ended")

    if broadcast.destination == "facebook":
        return Ingest(live_facebook.resume_facebook_live(broadcast.branch, broadcast.facebook_video_id, client=client))

    youtube = YouTube(broadcast.branch, client)
    try:
        yt_ingest = youtube.ingest(broadcast.stream_id)
    finally:
        youtube.close()

    if broadcast.destination == "both":
        fb_ingest = live_facebook.resume_facebook_live(broadcast.branch, broadcast.facebook_video_id, client=client)
        session_id = broadcast.relay_session_id or f"upcz-{broadcast.branch.slug}-{secrets.token_hex(6)}"
        if session_id != broadcast.relay_session_id:
            broadcast.relay_session_id = session_id
            broadcast.save(update_fields=["relay_session_id"])
        return live_facebook.open_relay_session(
            session_id,
            [{"name": "youtube", "url": yt_ingest.url}, {"name": "facebook", "url": fb_ingest}],
            client=client,
        )
    return yt_ingest


STAGES = {
    "created": "waiting", "ready": "waiting",
    "testStarting": "starting", "testing": "starting", "liveStarting": "starting",
    "live": "live",
    "complete": "ended", "revoked": "ended",
}


def youtube_state(broadcast, client=None, mark_ended=True):
    """What YouTube shows: {"stage": waiting | starting | live | ended, "health": good | ok | bad |
    noData | ""}. A service YouTube has ended is marked ended here too (when mark_ended is True)."""
    youtube = YouTube(broadcast.branch, client)
    try:
        found = youtube.call("GET", "liveBroadcasts", {"part": "status", "id": broadcast.broadcast_id})
        items = found.get("items") or []
        stage = STAGES.get(items[0]["status"].get("lifeCycleStatus", ""), "waiting") if items else "ended"
        health = ""
        if stage != "ended":
            streams = youtube.call("GET", "liveStreams", {"part": "status", "id": broadcast.stream_id})
            rows = streams.get("items") or []
            if rows:
                health = rows[0].get("status", {}).get("healthStatus", {}).get("status", "")
    finally:
        youtube.close()
    if mark_ended and stage == "ended" and broadcast.ended_at is None:
        broadcast.ended_at = timezone.now()
        broadcast.ended_by_name = "YouTube"
        broadcast.save(update_fields=["ended_at", "ended_by_name"])
    return {"stage": stage, "health": health}


def live_states(broadcast, client=None):
    """Status from YouTube and/or Facebook for an open broadcast. Marks ended once every active
    platform has ended."""
    yt = None
    fb = None
    if broadcast.broadcast_id:
        yt = youtube_state(broadcast, client=client, mark_ended=False)
    if broadcast.facebook_video_id:
        fb = live_facebook.facebook_live_state(broadcast, client=client)

    stages = [item["stage"] for item in (yt, fb) if item is not None]
    if stages and all(stage == "ended" for stage in stages) and broadcast.ended_at is None:
        if broadcast.relay_session_id:
            live_facebook.close_relay_session(broadcast.relay_session_id, client=client)
        broadcast.ended_at = timezone.now()
        broadcast.ended_by_name = "YouTube" if yt and not fb else ("Facebook" if fb and not yt else "YouTube and Facebook")
        broadcast.save(update_fields=["ended_at", "ended_by_name"])
    return yt, fb


def end(user, broadcast, client=None):
    """Stop any relay session, tell YouTube and/or Facebook the service is over, and delete any
    YouTube stream so every key stops working."""
    if not can_end(user, broadcast.branch):
        raise LiveProblem(NOT_ALLOWED, 403, "not_allowed")
    if broadcast.ended_at:
        return broadcast

    if broadcast.relay_session_id:
        live_facebook.close_relay_session(broadcast.relay_session_id, client=client)

    yt_error = None
    if broadcast.broadcast_id:
        try:
            youtube = YouTube(broadcast.branch, client)
        except LiveProblem as problem:
            if problem.code not in ("not_connected", "connect_again"):
                yt_error = problem
            youtube = None
        if youtube is not None:
            try:
                try:
                    youtube.call("POST", "liveBroadcasts/transition", {
                        "broadcastStatus": "complete", "id": broadcast.broadcast_id, "part": "status",
                    })
                except LiveProblem as problem:
                    if problem.code == "google_down":
                        yt_error = LiveProblem(END_NOT_HEARD, 502, "google_down")
                    elif problem.code == "daily_limit":
                        yt_error = problem
                    else:
                        # Refused: either it never showed (nothing to complete), so the empty broadcast
                        # is removed from the channel, or it is already over or gone.
                        if not _shown(youtube, broadcast):
                            youtube.quietly("DELETE", "liveBroadcasts", {"id": broadcast.broadcast_id})
                if yt_error is None:
                    youtube.quietly("DELETE", "liveStreams", {"id": broadcast.stream_id})
            finally:
                youtube.close()

    fb_error = None
    if broadcast.facebook_video_id:
        try:
            # When ending both, don't block YouTube cleanup on a Facebook timeout; raise only if nothing succeeded.
            live_facebook.end_facebook_live(
                broadcast.branch, broadcast.facebook_video_id, client=client, quiet=bool(broadcast.broadcast_id),
            )
        except LiveProblem as problem:
            fb_error = problem

    if yt_error is not None:
        raise yt_error
    if fb_error is not None:
        raise fb_error
    _mark_ended(user, broadcast)
    return broadcast


def _shown(youtube, broadcast):
    """Whether the broadcast went out (live, or finished): then its recording is kept."""
    try:
        found = youtube.call("GET", "liveBroadcasts", {"part": "status", "id": broadcast.broadcast_id})
    except LiveProblem:
        return True  # When in doubt, keep it.
    items = found.get("items") or []
    if not items:
        return True  # Already gone.
    return items[0]["status"].get("lifeCycleStatus") in ("live", "liveStarting", "complete")


def _mark_ended(user, broadcast):
    broadcast.ended_at = timezone.now()
    broadcast.ended_by_name = user.get_full_name() or user.username
    broadcast.save(update_fields=["ended_at", "ended_by_name"])
