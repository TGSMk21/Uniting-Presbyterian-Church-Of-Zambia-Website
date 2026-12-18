"""Import each branch's YouTube uploads as Sermons and keep `is_live` current.

Quota: each sync makes two 1-unit calls (playlistItems + videos), so a
5-minute schedule costs ~576 units/day per branch, well under YouTube's
10,000-unit default. search.list (100 units) is deliberately not used.
"""
import logging
from dataclasses import dataclass

import httpx
from django.conf import settings
from django.db import transaction
from django.utils.dateparse import parse_datetime

from .models import Sermon
from .push import queue_live
from .social_posts import post_for_sermon

logger = logging.getLogger(__name__)

API_BASE = "https://www.googleapis.com/youtube/v3"
TIMEOUT_SECONDS = 20  # background job; the API was seen taking 10s+ per call
RECENT_UPLOADS = 50  # playlistItems max page size


@dataclass
class SyncResult:
    created: int = 0
    live: int = 0
    error: str = ""


def _safe_reason(exc):
    """What went wrong, without the request's address (which holds the API key)."""
    if isinstance(exc, httpx.HTTPStatusError):
        return f"YouTube answered {exc.response.status_code}"
    return exc.__class__.__name__


def _reason(response):
    try:
        return response.json()["error"]["errors"][0]["reason"]
    except (ValueError, KeyError, IndexError, TypeError):
        return ""


def fetch_recent_videos(client, channel_id, api_key):
    """Public videos among the channel's latest uploads, newest first."""
    uploads_playlist = "UU" + channel_id[2:]
    playlist = client.get(f"{API_BASE}/playlistItems", params={
        "part": "contentDetails",
        "playlistId": uploads_playlist,
        "maxResults": RECENT_UPLOADS,
        "key": api_key,
    })
    if playlist.status_code == 404 and _reason(playlist) == "playlistNotFound":
        # YouTube only creates a channel's uploads list with its first video.
        return []
    playlist.raise_for_status()
    video_ids = [item["contentDetails"]["videoId"] for item in playlist.json().get("items", [])]
    if not video_ids:
        return []
    # videos.list omits private/deleted uploads and carries the live state.
    details = client.get(f"{API_BASE}/videos", params={
        "part": "snippet,contentDetails",
        "id": ",".join(video_ids),
        "key": api_key,
    })
    details.raise_for_status()
    return details.json().get("items", [])


def sync_branch(branch, client=None):
    """Sync one branch. Never raises for API problems: they are logged and
    returned in `SyncResult.error`, leaving existing sermons unchanged."""
    channel_id = branch.youtube_channel_id
    if not channel_id:
        return SyncResult()
    if not channel_id.startswith("UC"):
        logger.warning("Branch %s has an invalid YouTube channel ID: %r", branch.slug, channel_id)
        return SyncResult(error=f"invalid channel ID {channel_id!r}")
    api_key = settings.YOUTUBE_API_KEY
    if not api_key:
        logger.warning("YOUTUBE_API_KEY is not set; skipping YouTube sync")
        return SyncResult(error="YOUTUBE_API_KEY is not set")

    owns_client = client is None
    client = client or httpx.Client(timeout=TIMEOUT_SECONDS)
    try:
        videos = fetch_recent_videos(client, channel_id, api_key)
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        # Never the error's own text: httpx puts the full address, API key included, in it.
        reason = _safe_reason(exc)
        logger.warning("YouTube sync failed for branch %s: %s", branch.slug, reason)
        return SyncResult(error=reason)
    finally:
        if owns_client:
            client.close()

    result = SyncResult()
    live_ids = []
    new_sermons = []
    with transaction.atomic():
        for video in videos:
            snippet = video["snippet"]
            state = snippet.get("liveBroadcastContent", "none")
            if state == "upcoming":
                continue  # imported once it goes live
            if state == "live":
                live_ids.append(video["id"])
            duration = video.get("contentDetails", {}).get("duration", "")
            sermon, created = Sermon.objects.get_or_create(
                branch=branch,
                video_id=video["id"],
                defaults={
                    "title": snippet["title"][:300],
                    "description": snippet.get("description", ""),
                    "preached_at": parse_datetime(snippet["publishedAt"]),
                    "duration": duration,
                },
            )
            if created:
                result.created += 1
                new_sermons.append(sermon)
            elif sermon.duration != duration:
                # Duration is YouTube's to own; titles etc. may be edited by staff.
                Sermon.objects.filter(pk=sermon.pk).update(duration=duration)

        # For branches with a channel, YouTube is the source of truth for is_live.
        was_live = set(Sermon.objects.filter(branch=branch, is_live=True).values_list("video_id", flat=True))
        finished = Sermon.objects.filter(branch=branch, is_live=True).exclude(video_id__in=live_ids)
        finished_ids = list(finished.values_list("pk", flat=True))
        finished.update(is_live=False)
        result.live = Sermon.objects.filter(branch=branch, video_id__in=live_ids).update(is_live=True)
    # Members who asked are told when a service has just gone live (T35); once per service.
    titles = {video["id"]: video["snippet"]["title"] for video in videos}
    for video_id in live_ids:
        if video_id not in was_live:
            try:
                queue_live(branch, video_id, titles.get(video_id, ""))
            except Exception:  # noqa: BLE001 - the sync itself must still finish
                logger.exception("Couldn't queue the live message for branch %s", branch.slug)
    # A post for each new sermon (T32): a live one once it has finished, as a recording.
    for sermon in new_sermons:
        if sermon.video_id not in live_ids:
            post_for_sermon(sermon)
    for sermon in Sermon.objects.filter(pk__in=finished_ids):
        post_for_sermon(sermon)
    return result
