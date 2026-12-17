"""One video's details from YouTube, so staff adding a sermon by its link only
need to check them (docs/design/STAFF-APP.md, T29).

One videos.list call costs 1 unit of the channel sync's daily quota. The API key
never leaves the server: the app only sees the details.
"""
import logging
from dataclasses import dataclass, field

import httpx
from django.conf import settings
from django.utils.dateparse import parse_datetime

from .youtube_sync import API_BASE, _safe_reason

logger = logging.getLogger(__name__)

# Someone is waiting on the phone, so wait less than the background sync does.
TIMEOUT_SECONDS = 10


@dataclass
class Lookup:
    # "found", "not_found" (private, deleted or never existed) or "unavailable"
    # (no API key, or YouTube didn't answer). Staff can fill the details in by hand.
    state: str
    details: dict = field(default_factory=dict)


def thumbnail_for(video_id, thumbnails=None):
    """The video's picture: YouTube's largest of the usual sizes, or its standard address."""
    for size in ("maxres", "standard", "high", "medium", "default"):
        url = ((thumbnails or {}).get(size) or {}).get("url")
        if url:
            return url
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"


def details_from(video):
    snippet = video.get("snippet", {})
    live = video.get("liveStreamingDetails", {})
    # A live service's date is when it started, not when it was scheduled or uploaded.
    when = live.get("actualStartTime") or live.get("scheduledStartTime") or snippet.get("publishedAt")
    preached_at = parse_datetime(when) if when else None
    return {
        "title": (snippet.get("title") or "")[:300],
        "description": snippet.get("description") or "",
        "preached_at": preached_at.isoformat() if preached_at else None,
        "duration": video.get("contentDetails", {}).get("duration", ""),
        "thumbnail": thumbnail_for(video["id"], snippet.get("thumbnails")),
        "channel": snippet.get("channelTitle") or "",
        # "live", "upcoming" or "none"
        "live": snippet.get("liveBroadcastContent") or "none",
    }


def look_up(video_id, client=None):
    """Never raises for YouTube's problems: they come back as "unavailable"."""
    api_key = settings.YOUTUBE_API_KEY
    if not api_key:
        return Lookup("unavailable")
    owns_client = client is None
    client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        response = client.get(f"{API_BASE}/videos", params={
            "part": "snippet,contentDetails,liveStreamingDetails",
            "id": video_id,
            "key": api_key,
        })
        response.raise_for_status()
        items = response.json().get("items", [])
        if not items:
            return Lookup("not_found")
        return Lookup("found", details_from(items[0]))
    except (httpx.HTTPError, KeyError, ValueError, TypeError) as exc:
        # Never the error's own text: httpx puts the full address, API key included, in it.
        logger.warning("YouTube lookup failed for %s: %s", video_id, _safe_reason(exc))
        return Lookup("unavailable")
    finally:
        if owns_client:
            client.close()
