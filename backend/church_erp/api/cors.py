"""CORS for the Android app (MOBILE_APP_PLAN.md; review finding F01).

The app's WebView origin is allowed only for public reads the app makes. Staff
addresses stay limited to the website's origin (CORS_ALLOWED_ORIGINS)."""
import re

from django.conf import settings

APP_PATHS = re.compile(r"^/api/(app|branches)/")
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# The one address the app may send to: starting a gift (docs/design/GIVING.md).
APP_POST_PATHS = re.compile(r"^/api/app/giving/$")


def allow_app_origin(sender, request, **kwargs):
    origin = request.headers.get("Origin", "")
    if origin not in settings.APP_CORS_ORIGINS:
        return False
    path = request.path_info
    if request.method in SAFE_METHODS and APP_PATHS.match(path):
        return True
    return request.method == "POST" and bool(APP_POST_PATHS.match(path))
