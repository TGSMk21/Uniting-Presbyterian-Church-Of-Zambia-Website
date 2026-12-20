"""Posts for Facebook and WhatsApp (docs/design/SOCIAL.md, stage 1, T32): who may do what, the
words written for each platform, the picture, and the post made by itself when a branch
publishes a notice, an event, a sermon, a daily message or goes live.

Making a post never stops the thing it is made from: any failure is logged and passed over."""
import logging
import os
from datetime import timedelta

import httpx
from django.conf import settings
from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import Activity, ActivityPhoto, Announcement, LiveBroadcast, Sermon, SocialPost

logger = logging.getLogger(__name__)

TITLE_MAX = 200
FACEBOOK_MAX = 5000
WHATSAPP_MAX = 2000
LINK_MAX = 500
NOTE_MAX = 1000
# A sermon only gets a post while it is news: not every old video the YouTube sync brings in.
SERMON_NEWS_DAYS = 7
MESSAGE_NEWS_DAYS = 1
WRITER_ROLES = {"branch_admin", "content_editor"}
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
          "October", "November", "December"]


# --- Who may do what (SOCIAL.md, "Who can do what") ---------------------------------------------

def can_write(user, branch):
    """Write and edit posts, plan them and mark where they went. `branch` None is national."""
    if not user.is_active:
        return False
    if user.is_superuser:
        return True
    if branch is None:
        return user.role == "super_admin"
    if user.branch_id != branch.pk:
        return False
    # Content editors, the minister, and the branch's media team (T31's "May go live").
    return user.role in WRITER_ROLES or (user.may_go_live and user.role == "elder")


def can_approve(user, branch):
    """The branch's minister (its Branch Admin), or a national admin for any branch and for the
    national church's posts."""
    if not user.is_active:
        return False
    if user.is_superuser:
        return True
    return branch is not None and user.role == "branch_admin" and user.branch_id == branch.pk


def approvers(branch):
    """Who is told a post waits for approval: the branch's minister, or the national admins for
    the national church's posts and for a branch with no minister."""
    from django.contrib.auth import get_user_model
    people = get_user_model().objects.filter(is_active=True)
    if branch is not None:
        ministers = list(people.filter(role="branch_admin", branch=branch, is_superuser=False))
        if ministers:
            return ministers
    return list(people.filter(is_superuser=True))


def post_link(post):
    """The post's page on the dashboard."""
    return f"/dashboard/social/{post.branch.slug if post.branch_id else 'national'}/{post.pk}"


def posts_scope(user):
    """Whose posts this person looks after, for the dashboard's menu: "all" for a superuser,
    "national" for national staff, their branch's slug, or None."""
    if not user.is_active:
        return None
    if user.is_superuser:
        return "all"
    if can_write(user, None):
        return "national"
    branch = user.branch
    if branch is not None and (can_write(user, branch) or can_approve(user, branch)):
        return branch.slug
    return None


def person_name(user):
    return (user.get_full_name() or user.get_username()) if user else ""


# --- Words ---------------------------------------------------------------------------------------

def short(text, limit):
    """`text` cut to about `limit` characters at a word, for WhatsApp."""
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(",.;:")
    return f"{cut}..."


def day_words(day):
    return f"{DAYS[day.weekday()]} {day.day} {MONTHS[day.month - 1]}"


def site_link(path=""):
    return f"{settings.SITE_URL}{path}"


def branch_link(branch, path=""):
    return site_link(f"/{branch.slug}{path}") if branch else site_link(path or "/")


def join(*parts):
    return "\n\n".join(part for part in parts if part)


def words_for_notice(notice):
    link = branch_link(notice.branch, "#announcements")
    return {
        "title": notice.title,
        "link": link,
        "facebook_text": join(notice.title, notice.body.strip(), f"{notice.branch.name}: {link}"),
        "whatsapp_text": join(f"*{notice.title}*", short(notice.body, 500), link),
    }


def event_when(event):
    when = f"{day_words(event.date)}, {event.start_time:%H:%M}"
    return f"{when} to {event.end_time:%H:%M}" if event.end_time else when


def words_for_event(event):
    link = branch_link(event.branch, "/projects-and-events")
    when = event_when(event)
    place = "\n".join(part for part in (when, event.location.strip()) if part)
    return {
        "title": event.title,
        "link": link,
        "facebook_text": join(event.title, place, event.details.strip(), f"All are welcome. {link}"),
        "whatsapp_text": join(f"*{event.title}*\n{place}", short(event.details, 400), link),
    }


def words_for_sermon(sermon):
    link = branch_link(sermon.branch, f"/sermons/{sermon.video_id}") if sermon.video_id else branch_link(sermon.branch, "/sermons")
    preacher = f" by {sermon.minister.name}" if sermon.minister_id else ""
    heading = f"New sermon{preacher}: {sermon.title}"
    return {
        "title": sermon.title,
        "link": link,
        "facebook_text": join(heading, sermon.reference_verse, short(sermon.description, 600), f"Watch it here: {link}"),
        "whatsapp_text": join(f"*New sermon{preacher}:* {sermon.title}", sermon.reference_verse, f"Watch: {link}"),
    }


def words_for_message(message):
    branch = message.minister.branch
    link = branch_link(branch)
    verse = f"\u201c{message.verse_text.strip()}\u201d {message.reference_verse}".strip() if message.verse_text.strip() else message.reference_verse
    return {
        "title": message.title,
        "link": link,
        "facebook_text": join(message.title, verse, message.message.strip(), f"{message.minister.name}, {branch.name}. {link}"),
        "whatsapp_text": join(f"*{message.title}*", f"_{verse}_" if verse else "", short(message.message, 600), f"Read it all: {link}"),
    }


def words_for_live(broadcast):
    link = broadcast.watch_url
    fb = getattr(broadcast, "facebook_watch_url", "") or ""
    dest = getattr(broadcast, "destination", "youtube")
    if dest == "facebook":
        return {
            "title": broadcast.title,
            "link": link,
            "facebook_text": join(
                f"We are live now: {broadcast.title}",
                f"Join the service from {broadcast.branch.name} on Facebook: {link}",
            ),
            "whatsapp_text": join(f"*Live now:* {broadcast.title}", f"Watch on Facebook: {link}"),
        }
    extra = f"Or on Facebook: {fb}" if dest == "both" and fb else ""
    return {
        "title": broadcast.title,
        "link": link,
        "facebook_text": join(
            f"We are live now: {broadcast.title}",
            f"Join the service from {broadcast.branch.name} on YouTube: {link}",
        ),
        "whatsapp_text": join(f"*Live now:* {broadcast.title}", f"Watch on YouTube: {link}", extra),
    }


# --- The picture ---------------------------------------------------------------------------------

def _file_url(name, request=None):
    url = default_storage.url(name)
    return request.build_absolute_uri(url) if request and url.startswith("/") else url


def picture_source(post):
    """(kind, name, where it comes from) for the post's picture: kind "file" with a stored file's
    name, or "youtube" with a video ID. None when there is none. The uploaded picture comes
    first, then the item's own, then the branch's banner."""
    if post.image:
        return "file", post.image, "upload"
    if post.source_kind == "event" and post.source_id:
        photo = ActivityPhoto.objects.filter(activity_id=post.source_id).order_by("order", "pk").first()
        if photo:
            return "file", photo.image.name, "item"
    if post.source_kind in ("sermon", "live") and post.source_id:
        model = Sermon if post.source_kind == "sermon" else LiveBroadcast
        field = "video_id" if post.source_kind == "sermon" else "broadcast_id"
        video = model.objects.filter(pk=post.source_id).values_list(field, flat=True).first()
        if video:
            return "youtube", video, "item"
    if post.branch_id and post.branch.hero_image:
        return "file", post.branch.hero_image.name, "banner"
    return None


def youtube_thumbnail(video_id):
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"


def picture_for(post, request=None):
    """(address, where it comes from), or ("", "") when there is none."""
    source = picture_source(post)
    if source is None:
        return "", ""
    kind, name, origin = source
    return (_file_url(name, request) if kind == "file" else youtube_thumbnail(name)), origin


PICTURE_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif"}
PICTURE_DOWNLOAD_MAX = 10 * 1024 * 1024


def picture_file(post, client=None):
    """(bytes, content type) of the post's picture, to download and post by hand. None when
    there is none, or it can't be fetched."""
    source = picture_source(post)
    if source is None:
        return None
    kind, name, _origin = source
    try:
        if kind == "file":
            extension = os.path.splitext(name)[1].lower()
            with default_storage.open(name, "rb") as file:
                data = file.read(PICTURE_DOWNLOAD_MAX + 1)
            content_type = PICTURE_TYPES.get(extension, "application/octet-stream")
        else:
            owns = client is None
            client = client or httpx.Client(timeout=10)
            try:
                answer = client.get(youtube_thumbnail(name))
            finally:
                if owns:
                    client.close()
            if answer.status_code != 200:
                return None
            data, content_type = answer.content, "image/jpeg"
    except (OSError, httpx.HTTPError):
        logger.warning("Couldn't fetch the picture for post %s", post.pk)
        return None
    if len(data) > PICTURE_DOWNLOAD_MAX:
        return None
    return data, content_type


# --- Where a post stands -------------------------------------------------------------------------

def stage_of(post, today=None):
    """draft | sent_back | waiting | approved | planned | posted | missed."""
    if post.status == "draft":
        return "sent_back" if post.review_note else "draft"
    if post.status == "waiting":
        return "waiting"
    if post.posted:
        return "posted"
    if post.facebook_state == "scheduled":
        return "planned"  # Facebook posts it at its time (T34)
    if post.planned_for is None:
        return "approved"
    today = today or timezone.localdate()
    return "missed" if timezone.localtime(post.planned_for).date() < today else "planned"


# --- Posts made by themselves --------------------------------------------------------------------

def _make(kind, source_id, branch, words, user=None):
    if SocialPost.objects.filter(source_kind=kind, source_id=source_id).exists():
        return None
    try:
        with transaction.atomic():
            return SocialPost.objects.create(
                branch=branch, source_kind=kind, source_id=source_id,
                title=words["title"][:TITLE_MAX],
                facebook_text=words["facebook_text"][:FACEBOOK_MAX],
                whatsapp_text=words["whatsapp_text"][:WHATSAPP_MAX],
                link=words["link"][:LINK_MAX],
                written_by=user if user and user.is_authenticated else None,
                written_by_name=person_name(user) if user and user.is_authenticated else "",
            )
    except IntegrityError:
        return None  # made a moment ago by another save of the same item


def _safely(make):
    def wrapper(*args, **kwargs):
        try:
            return make(*args, **kwargs)
        except Exception:  # noqa: BLE001 - a post must never stop the item being published
            logger.exception("Couldn't make a post for %s", make.__name__)
            return None
    return wrapper


@_safely
def post_for_notice(notice, user=None):
    return _make("notice", notice.pk, notice.branch, words_for_notice(notice), user)


@_safely
def post_for_event(event, user=None):
    return _make("event", event.pk, event.branch, words_for_event(event), user)


@_safely
def post_for_sermon(sermon, user=None):
    if sermon.is_hidden or sermon.is_live:
        return None
    if sermon.preached_at < timezone.now() - timedelta(days=SERMON_NEWS_DAYS):
        return None
    return _make("sermon", sermon.pk, sermon.branch, words_for_sermon(sermon), user)


@_safely
def post_for_message(message, user=None):
    if message.status != "published":
        return None
    if message.date < timezone.localdate() - timedelta(days=MESSAGE_NEWS_DAYS):
        return None
    return _make("message", message.pk, message.minister.branch, words_for_message(message), user)


@_safely
def post_for_live(broadcast, user=None):
    return _make("live", broadcast.pk, broadcast.branch, words_for_live(broadcast), user)


@_safely
def forget_item(kind, source_id):
    """An item was deleted: its post goes too, unless it is already approved or has gone out."""
    SocialPost.objects.filter(source_kind=kind, source_id=source_id, status__in=["draft", "waiting"]).delete()
