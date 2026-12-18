"""The church's and each branch's Facebook, WhatsApp and YouTube addresses
(docs/design/SOCIAL.md, T32). Only real addresses on those sites are kept, so a link on the
website always goes where it says."""
import re
from urllib.parse import urlsplit

from django.core.exceptions import ValidationError

MAX_LENGTH = 300

FACEBOOK_HOSTS = {"facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.com", "www.fb.com"}
WHATSAPP_HOSTS = {"whatsapp.com", "www.whatsapp.com"}
YOUTUBE_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com"}

FACEBOOK_ERROR = "Please paste the whole address of the Facebook page, as it shows in the browser on facebook.com."
WHATSAPP_ERROR = "Please paste the WhatsApp channel's link, or a group's invite link."
YOUTUBE_ERROR = "Please paste the whole address of the YouTube channel, as it shows in the browser on youtube.com."


def _parts(value, error):
    value = (value or "").strip()
    if not value:
        return value, None, []
    if len(value) > MAX_LENGTH or any(c.isspace() for c in value):
        raise ValidationError(error)
    try:
        url = urlsplit(value)
        host = (url.hostname or "").lower()
    except ValueError:
        raise ValidationError(error)
    if url.scheme != "https" or url.username or url.password or url.port:
        raise ValidationError(error)
    return value, host, [part for part in url.path.split("/") if part]


def clean_facebook(value):
    value, host, parts = _parts(value, FACEBOOK_ERROR)
    if value and (host not in FACEBOOK_HOSTS or not parts):
        raise ValidationError(FACEBOOK_ERROR)
    return value


def clean_whatsapp(value):
    value, host, parts = _parts(value, WHATSAPP_ERROR)
    if not value:
        return value
    channel = host in WHATSAPP_HOSTS and len(parts) >= 2 and parts[0] == "channel"
    group = host == "chat.whatsapp.com" and len(parts) == 1
    if not (channel or group):
        raise ValidationError(WHATSAPP_ERROR)
    return value


def clean_youtube(value):
    value, host, parts = _parts(value, YOUTUBE_ERROR)
    if value and (host not in YOUTUBE_HOSTS or not parts):
        raise ValidationError(YOUTUBE_ERROR)
    return value


CLEANERS = {"facebook": clean_facebook, "whatsapp": clean_whatsapp, "youtube": clean_youtube}


YOUTUBE_CHANNEL = re.compile(r"^UC[\w-]{10,}$")


def branch_links(branch):
    """The branch's public Facebook page, WhatsApp channel and YouTube channel, for the app's
    Today page (T33). Empty strings for the ones it hasn't set."""
    channel = (branch.youtube_channel_id or "").strip()
    return {
        "facebook": branch.facebook_url or "",
        "whatsapp": branch.whatsapp_url or "",
        "youtube": f"https://www.youtube.com/channel/{channel}" if YOUTUBE_CHANNEL.match(channel) else "",
    }
