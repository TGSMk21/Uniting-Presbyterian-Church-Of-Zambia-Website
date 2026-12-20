"""Going live on a branch's Facebook Page, and relaying one phone stream to both YouTube and
Facebook at the same time (docs/design/STAFF-APP.md, "Also live on Facebook").

Reuses the branch's connected FacebookPage (T34): on Meta's Live Video API, broadcasting to a Page
uses the same Page token with pages_read_engagement and pages_manage_posts. Stream keys and relay
secrets are never stored in the database or written to logs.
"""
import logging
from dataclasses import dataclass

import httpx
from django.conf import settings
from django.utils import timezone

from . import facebook_pages

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 15

FB_NOT_SET_UP = "Going live on Facebook isn't set up yet: the church's Meta app is still to be added."
FB_NOT_CONNECTED = (
    "The branch's Facebook page isn't connected yet. The minister connects it on the website: "
    "Social posts, Connect Facebook page."
)
FB_CONNECT_AGAIN = (
    "Facebook no longer accepts the branch's page permission. The minister connects the page "
    "again on the website: Social posts."
)
FB_NO_PERMISSION = (
    "Facebook says this connection can't start a live video on the page. Make sure the page has "
    "at least 100 followers and the minister connects it again as a page admin."
)
FB_DOWN = "Facebook didn't answer. Please try again in a moment."
FB_REFUSED = "Facebook couldn't start the live video. Check that the page is allowed to go live, then try again."
FB_END_NOT_HEARD = "Facebook didn't hear that the service ended. Please try again."

RELAY_NOT_SET_UP = (
    "Streaming to YouTube and Facebook at the same time needs the church's relay server to be "
    "set up. You can still go live on YouTube or Facebook on its own."
)
RELAY_DOWN = "The live relay server didn't answer. Please try again, or go live on YouTube or Facebook on its own."


@dataclass
class FacebookLive:
    video_id: str
    watch_url: str
    ingest_url: str


def facebook_status(branch):
    """Whether this branch can go live on Facebook."""
    page = facebook_pages.page_for(branch)
    return {
        "set_up": facebook_pages.is_set_up(),
        "connected": page is not None and not page.broken_at,
        "needs_connecting_again": bool(page and page.broken_at),
        "page_name": page.page_name if page else "",
    }


def relay_is_set_up():
    return bool(settings.LIVE_RELAY_URL and settings.LIVE_RELAY_TOKEN)


def _description(branch):
    return f"A live service from {branch.name}, Uniting Presbyterian Church in Zambia."


def _watch_url(permalink, video_id):
    raw = str(permalink or "").strip()
    if raw.startswith("https://") or raw.startswith("http://"):
        return raw
    if raw.startswith("/"):
        return f"https://www.facebook.com{raw}"
    return f"https://www.facebook.com/watch/?v={video_id}" if video_id else ""


def _page_and_token(branch):
    from .youtube_live import LiveProblem

    if not facebook_pages.is_set_up():
        raise LiveProblem(FB_NOT_SET_UP, 503, "facebook_not_set_up")
    page = facebook_pages.page_for(branch)
    if page is None:
        raise LiveProblem(FB_NOT_CONNECTED, 409, "facebook_not_connected")
    if page.broken_at:
        raise LiveProblem(FB_CONNECT_AGAIN, 409, "facebook_connect_again")
    try:
        token = facebook_pages.unseal(page.page_token)
    except facebook_pages.NotConnected:
        _mark_broken(page)
        raise LiveProblem(FB_CONNECT_AGAIN, 409, "facebook_connect_again")
    return page, token


def _mark_broken(page):
    if page.broken_at is None:
        page.broken_at = timezone.now()
        page.save(update_fields=["broken_at"])


def _problem_for(page, error):
    from .youtube_live import LiveProblem

    logger.warning("Facebook live answered %s (code %s)", error.status, error.code)
    if error.code == 190:
        _mark_broken(page)
        return LiveProblem(FB_CONNECT_AGAIN, 409, "facebook_connect_again")
    if error.status == 403 or error.code == 10 or (error.code is not None and 200 <= error.code <= 299):
        return LiveProblem(FB_NO_PERMISSION, 409, "facebook_no_permission")
    if error.status >= 500:
        return LiveProblem(FB_DOWN, 502, "facebook_down")
    return LiveProblem(FB_REFUSED, 502, "facebook_refused")


def start_facebook_live(branch, title, privacy="public", client=None):
    """Create a Facebook Live Video on the branch's connected Page."""
    from .youtube_live import LiveProblem

    page, token = _page_and_token(branch)
    owns = client is None
    http = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        body = facebook_pages.call(
            http,
            "POST",
            f"{page.page_id}/live_videos",
            token=token,
            params={"fields": "id,secure_stream_url,stream_url,permalink_url,status"},
            data={
                "status": "LIVE_NOW" if privacy == "public" else "UNPUBLISHED",
                "title": title,
                "description": _description(branch),
            },
        )
    except facebook_pages.GraphError as error:
        raise _problem_for(page, error)
    except httpx.HTTPError:
        raise LiveProblem(FB_DOWN, 502, "facebook_down")
    finally:
        if owns:
            http.close()

    video_id = str(body.get("id") or "").strip()
    ingest_url = str(body.get("secure_stream_url") or body.get("stream_url") or "").strip()
    if not video_id or not ingest_url:
        raise LiveProblem(FB_REFUSED, 502, "facebook_refused")
    return FacebookLive(
        video_id=video_id,
        watch_url=_watch_url(body.get("permalink_url"), video_id),
        ingest_url=ingest_url,
    )


FB_STAGES = {
    "LIVE": "live",
    "UNPUBLISHED": "waiting",
    "SCHEDULED_UNPUBLISHED": "waiting",
    "SCHEDULED_LIVE": "waiting",
    "LIVE_STOPPED": "ended",
    "PROCESSING": "ended",
    "VOD": "ended",
}


def resume_facebook_live(branch, video_id, client=None):
    """Fetch the RTMPS ingest URL again for an open Facebook Live Video."""
    from .youtube_live import ENDED, LiveProblem

    page, token = _page_and_token(branch)
    owns = client is None
    http = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        body = facebook_pages.call(
            http,
            "GET",
            video_id,
            token=token,
            params={"fields": "status,secure_stream_url,stream_url,permalink_url"},
        )
    except facebook_pages.GraphError as error:
        if error.status == 404 or error.code == 100:
            raise LiveProblem(ENDED, 410, "ended")
        raise _problem_for(page, error)
    except httpx.HTTPError:
        raise LiveProblem(FB_DOWN, 502, "facebook_down")
    finally:
        if owns:
            http.close()

    stage = FB_STAGES.get(str(body.get("status") or "").upper(), "waiting")
    if stage == "ended":
        raise LiveProblem(ENDED, 410, "ended")
    ingest_url = str(body.get("secure_stream_url") or body.get("stream_url") or "").strip()
    if not ingest_url:
        raise LiveProblem(ENDED, 410, "ended")
    return ingest_url


def facebook_live_state(broadcast, client=None):
    """What Facebook shows: {"stage": waiting | live | ended}."""
    from .youtube_live import LiveProblem

    try:
        page, token = _page_and_token(broadcast.branch)
    except LiveProblem:
        return {"stage": "waiting"}
    owns = client is None
    http = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        body = facebook_pages.call(
            http,
            "GET",
            broadcast.facebook_video_id,
            token=token,
            params={"fields": "status,permalink_url"},
        )
    except facebook_pages.GraphError as error:
        if error.status == 404 or error.code == 100:
            return {"stage": "ended"}
        if error.code == 190:
            _mark_broken(page)
        return {"stage": "waiting"}
    except httpx.HTTPError:
        return {"stage": "waiting"}
    finally:
        if owns:
            http.close()

    permalink = _watch_url(body.get("permalink_url"), broadcast.facebook_video_id)
    if permalink and permalink != broadcast.facebook_watch_url:
        broadcast.facebook_watch_url = permalink
        broadcast.save(update_fields=["facebook_watch_url"])
    stage = FB_STAGES.get(str(body.get("status") or "").upper(), "waiting")
    return {"stage": stage}


def end_facebook_live(branch, video_id, client=None, quiet=False):
    """Tell Facebook the live video has ended (transitions to VOD on the Page)."""
    from .youtube_live import LiveProblem

    if not video_id:
        return
    try:
        page, token = _page_and_token(branch)
    except LiveProblem:
        return
    owns = client is None
    http = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        facebook_pages.call(
            http,
            "POST",
            video_id,
            token=token,
            data={"end_live_video": "true"},
        )
    except facebook_pages.GraphError as error:
        if error.code == 190:
            _mark_broken(page)
        elif error.status >= 500 and not quiet:
            raise LiveProblem(FB_END_NOT_HEARD, 502, "facebook_down")
        else:
            # Already ended or never received video: leave clean.
            logger.warning("Ending Facebook live video answered %s (code %s)", error.status, error.code)
    except httpx.HTTPError:
        if not quiet:
            raise LiveProblem(FB_END_NOT_HEARD, 502, "facebook_down")
        logger.warning("Ending Facebook live video failed: no answer")
    finally:
        if owns:
            http.close()


# --- Relay server control API (relay/server.mjs) -------------------------------------------------

def open_relay_session(session_id, targets, client=None):
    """Ask the church's relay server to accept one RTMP stream from the phone and copy it to every
    target (YouTube and Facebook). Returns the phone's single ingest URL."""
    from .youtube_live import Ingest, LiveProblem

    if not relay_is_set_up():
        raise LiveProblem(RELAY_NOT_SET_UP, 503, "relay_not_set_up")
    owns = client is None
    http = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        response = http.post(
            f"{settings.LIVE_RELAY_URL}/sessions",
            headers={"Authorization": f"Bearer {settings.LIVE_RELAY_TOKEN}"},
            json={"session_id": session_id, "targets": targets},
        )
    except httpx.HTTPError:
        raise LiveProblem(RELAY_DOWN, 502, "relay_down")
    finally:
        if owns:
            http.close()

    if response.status_code not in (200, 201):
        logger.warning("Live relay server answered %s", response.status_code)
        raise LiveProblem(RELAY_DOWN, 502, "relay_down")
    try:
        data = response.json()
    except ValueError:
        raise LiveProblem(RELAY_DOWN, 502, "relay_down")
    ingest_url = str(data.get("ingest_url") or "").strip()
    if not ingest_url:
        raise LiveProblem(RELAY_DOWN, 502, "relay_down")
    return Ingest(ingest_url)


def close_relay_session(session_id, client=None):
    """Stop the relay fan-out and revoke the temporary stream key. Never raises."""
    if not session_id or not relay_is_set_up():
        return
    owns = client is None
    http = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        response = http.delete(
            f"{settings.LIVE_RELAY_URL}/sessions/{session_id}",
            headers={"Authorization": f"Bearer {settings.LIVE_RELAY_TOKEN}"},
        )
        if response.status_code >= 400 and response.status_code != 404:
            logger.warning("Closing live relay session answered %s", response.status_code)
    except httpx.HTTPError:
        logger.warning("Closing live relay session failed: no answer")
    finally:
        if owns:
            http.close()
