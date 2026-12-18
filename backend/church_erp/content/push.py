"""Push notifications to the app (docs/tasks/T35-push-notifications.md).

Messages go into an outbox (`PushMessage`) when they are made: a branch is live, a daily message
is published, an event is added, a notice is saved for members' phones, or a staff member is told
something that needs them (anything under the dashboard's bell, or a daily message to check). They are sent through
Firebase Cloud Messaging's HTTP v1 API, straight away in a background thread once the save has
gone through, and again by the regular task call for anything due or left over. Each message goes
once, and is dropped if it is no longer wanted or has gone stale.

The server signs in to Google with the service account key in FCM_SERVICE_ACCOUNT (Render only).
Neither the key nor the short-lived access token is ever logged.
"""
import base64
import json
import logging
import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time as clock, timedelta

import httpx
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from django.conf import settings
from django.db import connection, transaction
from django.db.models import Q
from django.utils import timezone

from church_erp.ai_messages.models import DailyMessage

from .models import Activity, Announcement, LiveBroadcast, PushDevice, PushMessage, Sermon, SocialPost

logger = logging.getLogger(__name__)

FCM = "https://fcm.googleapis.com"
TOKEN_URL = "https://oauth2.googleapis.com/token"
SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
TIMEOUT_SECONDS = 10
WORKERS = 8
SEND_SECONDS = 25

LIVE_FOR = timedelta(hours=2)
KEEP_FOR = timedelta(days=3)
FORGET_AFTER = timedelta(days=90)
NIGHT_STARTS = 21
STAFF_MORNING = 6
DAILY_MORNING = 6
NOTICE_MORNING = 7

TOKEN_MAX = 512
TOKEN_RE = re.compile(r"^[A-Za-z0-9_:\-.]{20,512}$")
CHANNELS = {"live": "live", "daily": "daily", "event": "events", "notice": "notices", "staff": "staff"}
# Which of a phone's switches each kind of member message needs.
SWITCHES = {"live": "live", "daily": "daily", "event": "events", "notice": "notices"}
NAVY = "#182868"
POST_LINK = re.compile(r"^/dashboard/social/([a-z0-9-]+)(?:/(\d{1,10}))?$")


class Refused(Exception):
    """Google didn't accept our key, or couldn't be reached to check it. Nothing was sent."""


def short(text, limit):
    text = " ".join((text or "").split())
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(",.;:")
    return f"{cut}..."


# --- The key --------------------------------------------------------------------------------------

def _account():
    raw = settings.FCM_SERVICE_ACCOUNT
    if not raw:
        return None
    try:
        account = json.loads(raw)
        needed = [account["project_id"], account["client_email"], account["private_key"]]
    except (ValueError, KeyError, TypeError):
        logger.warning("FCM_SERVICE_ACCOUNT isn't a Firebase service account key, so no push is sent.")
        return None
    if not all(isinstance(value, str) and value for value in needed):
        logger.warning("FCM_SERVICE_ACCOUNT is missing part of the key, so no push is sent.")
        return None
    return account


def configured():
    return _account() is not None


_token = {"value": "", "until": 0.0, "for": ""}
_token_lock = threading.Lock()


def _b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=")


def _assertion(account, now):
    """A JWT signed with the service account's key, swapped at Google for an access token."""
    header = {"alg": "RS256", "typ": "JWT"}
    if account.get("private_key_id"):
        header["kid"] = account["private_key_id"]
    claims = {"iss": account["client_email"], "scope": SCOPE, "aud": TOKEN_URL,
              "iat": int(now), "exp": int(now) + 3600}
    signing_input = b".".join(
        _b64(json.dumps(part, separators=(",", ":")).encode()) for part in (header, claims)
    )
    key = serialization.load_pem_private_key(account["private_key"].encode(), password=None)
    signature = key.sign(signing_input, padding.PKCS1v15(), hashes.SHA256())
    return (signing_input + b"." + _b64(signature)).decode()


def access_token(account, client):
    now = time.time()
    with _token_lock:
        if _token["value"] and _token["for"] == account["client_email"] and now < _token["until"]:
            return _token["value"]
        try:
            assertion = _assertion(account, now)
        except (ValueError, TypeError) as exc:
            raise Refused("The service account's private key can't be read.") from exc
        try:
            response = client.post(TOKEN_URL, data={
                "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion,
            })
        except httpx.HTTPError as exc:
            raise Refused(f"Google's sign-in didn't answer ({type(exc).__name__}).") from exc
        if response.status_code != 200:
            raise Refused(f"Google's sign-in refused the key ({response.status_code}).")
        try:
            body = response.json()
            value = str(body["access_token"])
            lasts = int(body.get("expires_in", 3600))
        except (ValueError, KeyError, TypeError) as exc:
            raise Refused("Google's sign-in gave an answer we couldn't read.") from exc
        _token.update(value=value, until=now + max(60, lasts - 120), **{"for": account["client_email"]})
        return value


def forget_access_token():
    with _token_lock:
        _token.update(value="", until=0.0, **{"for": ""})


# --- When ------------------------------------------------------------------------------------------

def _at(day, hour):
    return timezone.make_aware(datetime.combine(day, clock(hour)))


def after_night(moment, morning):
    """`moment`, or the next `morning` o'clock (Zambia's time) if it falls in the night."""
    local = timezone.localtime(moment)
    if local.hour >= NIGHT_STARTS:
        return _at(local.date() + timedelta(days=1), morning)
    if local.hour < morning:
        return _at(local.date(), morning)
    return moment


def notice_times(notice, now):
    """When a notice's message may go, and when it is too late."""
    first_morning = _at(notice.starts_on, NOTICE_MORNING)
    send_after = first_morning if first_morning > now else after_night(now, NOTICE_MORNING)
    expires = send_after + KEEP_FOR
    if notice.ends_on:
        expires = min(expires, _at(notice.ends_on + timedelta(days=1), 0))
    return send_after, expires


# --- Making messages --------------------------------------------------------------------------------

def _queue(key, **fields):
    message, created = PushMessage.objects.get_or_create(key=key[:100], defaults=fields)
    if created and message.send_after <= timezone.now():
        kick()
    return message


def queue_live(branch, video_id, title, privacy="public"):
    """"Alpha is live now", once per live service. Unlisted services are never announced."""
    if branch is None or not video_id or privacy != "public":
        return None
    if LiveBroadcast.objects.filter(broadcast_id=video_id).exclude(privacy="public").exists():
        return None
    now = timezone.now()
    return _queue(
        f"live:{video_id}", kind="live", branch=branch, ref=str(video_id)[:64],
        title=short(f"{branch.name} is live now", 200), body=short(title, 200),
        data={"open": "live", "branch": branch.slug}, send_after=now, expires_at=now + LIVE_FOR,
    )


def queue_notice(notice):
    """A new notice for members who turned notices on; kept in step while it waits."""
    if not notice.send_to_phones:
        return None
    now = timezone.now()
    send_after, expires = notice_times(notice, now)
    fields = {
        "kind": "notice", "branch": notice.branch, "ref": str(notice.pk),
        "title": short(notice.title, 200), "body": short(notice.body, 160),
        "data": {"open": "notice", "branch": notice.branch.slug, "id": str(notice.pk)},
        "send_after": send_after, "expires_at": expires,
    }
    message, created = PushMessage.objects.get_or_create(key=f"notice:{notice.pk}", defaults=fields)
    if not created and message.finished_at is None:
        for name in ("title", "body", "send_after", "expires_at"):
            setattr(message, name, fields[name])
        message.save(update_fields=["title", "body", "send_after", "expires_at"])
    if message.finished_at is None and message.send_after <= now:
        kick()
    return message


def _daily_text(daily):
    verse = short(daily.verse_text, 150)
    if verse:
        return f"{verse} ({daily.reference_verse})" if daily.reference_verse else verse
    return short(daily.message, 160)


def queue_daily(daily):
    """The day's message and its verse, at 06:00 on its day (or when it is published, if later),
    once per branch and day. Nothing for a day that has passed or is nearly over."""
    branch = getattr(daily.minister, "branch", None)
    if daily.status != "published" or branch is None:
        return None
    now = timezone.now()
    end = _at(daily.date + timedelta(days=1), 0)
    first = _at(daily.date, DAILY_MORNING)
    send_after = first if first > now else after_night(now, DAILY_MORNING)
    if send_after >= end:
        return None
    fields = {
        "kind": "daily", "branch": branch, "ref": str(daily.pk),
        "title": short(f"Today's message: {daily.title}", 200), "body": _daily_text(daily),
        "data": {"open": "message", "branch": branch.slug, "id": str(daily.pk)},
        "send_after": send_after, "expires_at": end,
    }
    message, created = PushMessage.objects.get_or_create(
        key=f"daily:{branch.pk}:{daily.date.isoformat()}", defaults=fields,
    )
    # Changed before it went: the phones get the new words. Another minister's message for the
    # same day doesn't replace the first.
    if not created and message.finished_at is None and message.ref == str(daily.pk):
        for name in ("title", "body", "send_after"):
            setattr(message, name, fields[name])
        message.save(update_fields=["title", "body", "send_after"])
    if message.finished_at is None and message.send_after <= now:
        kick()
    return message


def event_starts(activity):
    return timezone.make_aware(datetime.combine(activity.date, activity.start_time))


def queue_event(activity):
    """A new event, once, for members who turned events on. Not for one that has started."""
    now = timezone.now()
    starts = event_starts(activity)
    if activity.branch_id is None or starts <= now:
        return None
    send_after = after_night(now, NOTICE_MORNING)
    expires = min(send_after + KEEP_FOR, starts)
    if send_after >= expires:
        return None
    local = timezone.localtime(starts)
    when = f"{local:%A} {local.day} {local:%B} at {local:%H:%M}"
    return _queue(
        f"event:{activity.pk}", kind="event", branch=activity.branch, ref=str(activity.pk),
        title=short(f"New event: {activity.title}", 200),
        body=short(", ".join(part for part in (when, activity.location) if part), 200),
        data={"open": "event", "branch": activity.branch.slug, "id": str(activity.pk)},
        send_after=send_after, expires_at=expires,
    )


def forget_notice(pk):
    PushMessage.objects.filter(key=f"notice:{pk}", finished_at__isnull=True).update(
        finished_at=timezone.now(), outcome="dropped",
    )


def notice_phones(notice):
    """What happened to a notice's message, for the forms: None, or {"state", "count", "at"}."""
    message = PushMessage.objects.filter(key=f"notice:{notice.pk}").first()
    if message is None:
        return None
    if message.outcome == "sent":
        return {"state": "sent", "count": message.reached, "at": message.finished_at}
    if message.outcome == "dropped":
        return {"state": "dropped", "count": 0, "at": message.finished_at}
    return {"state": "waiting", "count": 0, "at": message.send_after}


def _staff_devices(person, now):
    return PushDevice.objects.filter(
        session__user=person, session__ended_at__isnull=True, session__expires_at__gt=now,
        last_seen_at__gte=now - FORGET_AFTER,
    )


def _staff_data(link):
    """What a tap opens: a post, the posts list, or (for the workspace and giving, which aren't in
    the app) the page on the dashboard. Returns the data and the post's id, if any."""
    found = POST_LINK.match(link or "")
    if found:
        scope, post_id = found.groups()
        if post_id:
            return {"postId": post_id, "scope": scope}, post_id
        return {"open": "posts", "scope": scope}, ""
    return {"open": "dashboard", "link": link or "/dashboard"}, ""


def queue_for_person(person, title, body, link="", *, data=None, ref=""):
    """A message for one staff member signed in to the app on a phone; nothing if they aren't.
    `link` is the dashboard page it is about; `data` and `ref` replace what it would give."""
    now = timezone.now()
    if person is None or not _staff_devices(person, now).exists():
        return None
    found_data, post_id = _staff_data(link)
    send_after = after_night(now, STAFF_MORNING)
    return _queue(
        f"staff:{uuid.uuid4().hex}", kind="staff", person=person, ref=ref or post_id,
        title=short(title, 200), body=short(body, 300), data=data or found_data,
        send_after=send_after, expires_at=send_after + KEEP_FOR,
    )


def queue_draft(daily):
    """A daily message waiting to be checked, for the branch's staff who check them."""
    from church_erp.accounts.models import User
    from .page_content import EDITOR_ROLES

    branch = getattr(daily.minister, "branch", None)
    if branch is None or daily.status != "pending_review":
        return []
    people = User.objects.filter(branch=branch, role__in=EDITOR_ROLES, is_active=True, is_staff=True)
    local = datetime.combine(daily.date, clock(12))
    day = f"{local:%A} {local.day} {local:%B}"
    made = []
    for person in people:
        message = queue_for_person(
            person, "A daily message to check", f"{daily.title}: for {day}. Please check it before it goes out.",
            data={"open": "messages", "scope": branch.slug}, ref=f"draft:{daily.pk}",
        )
        if message is not None:
            made.append(message)
    return made


# --- Sending ----------------------------------------------------------------------------------------

OK, GONE, REFUSED, SKIPPED = "ok", "gone", "refused", "skipped"


def _still_wanted(message):
    if message.kind == "live":
        return (
            Sermon.objects.filter(branch=message.branch, video_id=message.ref, is_live=True).exists()
            or LiveBroadcast.objects.filter(broadcast_id=message.ref, ended_at__isnull=True).exists()
        )
    if message.kind == "notice":
        return message.ref.isdigit() and Announcement.objects.filter(pk=int(message.ref), branch=message.branch).exists()
    if message.kind == "daily":
        return message.ref.isdigit() and DailyMessage.objects.filter(pk=int(message.ref), status="published").exists()
    if message.kind == "event":
        today = timezone.localdate()
        return message.ref.isdigit() and Activity.objects.filter(pk=int(message.ref), date__gte=today).exists()
    if message.ref.startswith("draft:"):
        pk = message.ref.removeprefix("draft:")
        return pk.isdigit() and DailyMessage.objects.filter(pk=int(pk), status="pending_review").exists()
    if message.ref:
        return message.ref.isdigit() and SocialPost.objects.filter(pk=int(message.ref)).exists()
    return True


def _devices(message, now):
    if message.kind == "staff":
        return _staff_devices(message.person, now)
    rows = PushDevice.objects.filter(branch=message.branch, last_seen_at__gte=now - FORGET_AFTER)
    return rows.filter(**{SWITCHES[message.kind]: True})


def payload(message, token, now):
    ttl = max(60, int((message.expires_at - now).total_seconds()))
    notification = {"title": message.title}
    if message.body:
        notification["body"] = message.body
    return {"message": {
        "token": token,
        "notification": notification,
        "data": {str(k): str(v) for k, v in (message.data or {}).items()},
        "android": {
            "priority": "high" if message.kind in ("live", "staff") else "normal",
            "ttl": f"{ttl}s",
            "notification": {"channel_id": CHANNELS[message.kind], "tag": message.key[:64], "color": NAVY},
        },
    }}


def _outcome(response):
    if response.status_code == 200:
        return OK
    try:
        error = response.json().get("error") or {}
    except (ValueError, AttributeError):
        error = {}
    codes = {str(error.get("status", ""))}
    for detail in error.get("details") or []:
        if isinstance(detail, dict):
            codes.add(str(detail.get("errorCode", "")))
    words = str(error.get("message", "")).lower()
    if response.status_code == 404 or "UNREGISTERED" in codes or "SENDER_ID_MISMATCH" in codes:
        return GONE
    if response.status_code == 400 and "INVALID_ARGUMENT" in codes and "token" in words:
        return GONE
    if response.status_code in (401, 403):
        return REFUSED
    return SKIPPED


def _send_one(client, url, headers, body):
    try:
        return _outcome(client.post(url, json=body, headers=headers))
    except httpx.HTTPError:
        return SKIPPED


def _deliver(message, devices, account, client, now):
    token = access_token(account, client)
    url = f"{FCM}/v1/projects/{account['project_id']}/messages:send"
    headers = {"Authorization": f"Bearer {token}"}

    def one(device):
        pk, device_token = device
        return pk, _send_one(client, url, headers, payload(message, device_token, now))

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        results = list(pool.map(one, devices))
    outcomes = [outcome for _, outcome in results]
    if REFUSED in outcomes and OK not in outcomes:
        forget_access_token()
        raise Refused("Firebase refused the key.")
    return outcomes.count(OK), [pk for pk, outcome in results if outcome == GONE]


def _finish(message, outcome, reached=0):
    message.finished_at, message.outcome, message.reached = timezone.now(), outcome, reached
    message.save(update_fields=["finished_at", "outcome", "reached"])


def tidy(now):
    """Drops messages gone stale, and forgets phones nobody needs to reach."""
    dropped = PushMessage.objects.filter(finished_at__isnull=True, expires_at__lte=now).update(
        finished_at=now, outcome="dropped",
    )
    PushMessage.objects.filter(finished_at__lt=now - FORGET_AFTER).delete()
    PushDevice.objects.filter(last_seen_at__lt=now - FORGET_AFTER).delete()
    signed_out = Q(session__isnull=True) | Q(session__ended_at__isnull=False) | Q(session__expires_at__lte=now)
    PushDevice.objects.filter(live=False, daily=False, events=False, notices=False).filter(signed_out).delete()
    return dropped


def send_due(client=None, seconds=SEND_SECONDS):
    """Sends what is due, for at most about `seconds`. Safe to run from several places at once."""
    counts = {"sent": 0, "dropped": tidy(timezone.now()), "reached": 0}
    account = _account()
    if account is None:
        return counts
    owns_client = client is None
    client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    deadline = time.monotonic() + seconds
    try:
        while time.monotonic() < deadline:
            with transaction.atomic():
                now = timezone.now()
                message = (
                    PushMessage.objects.select_for_update(skip_locked=True)
                    .filter(finished_at__isnull=True, send_after__lte=now, expires_at__gt=now)
                    .order_by("send_after", "pk").first()
                )
                if message is None:
                    break
                if not _still_wanted(message):
                    _finish(message, "dropped")
                    counts["dropped"] += 1
                    continue
                devices = list(_devices(message, now).values_list("pk", "token"))
                reached, gone = _deliver(message, devices, account, client, now) if devices else (0, [])
                PushDevice.objects.filter(pk__in=gone).delete()
                _finish(message, "sent", reached)
                counts["sent"] += 1
                counts["reached"] += reached
    except Refused as problem:
        logger.warning("Push notifications weren't sent. %s", problem)
        counts["refused"] = True
    finally:
        if owns_client:
            client.close()
    return counts


# --- Straight away, in the background ---------------------------------------------------------------

_sending = threading.Lock()
_again = threading.Event()


def kick():
    """Sends what is due once the current save has gone through, without holding up the answer."""
    if settings.PUSH_SEND_IN_BACKGROUND and configured():
        transaction.on_commit(lambda: _start_thread(_run))


def _start_thread(target):
    threading.Thread(target=target, name="push", daemon=True).start()


def _run():
    if not _sending.acquire(blocking=False):
        _again.set()  # The thread already sending picks this up when it finishes.
        return
    try:
        while True:
            _again.clear()
            try:
                send_due()
            except Exception:  # noqa: BLE001 - a background thread must never take the server down
                logger.exception("Sending push notifications failed.")
            if not _again.is_set():
                break
    finally:
        _sending.release()
        connection.close()
