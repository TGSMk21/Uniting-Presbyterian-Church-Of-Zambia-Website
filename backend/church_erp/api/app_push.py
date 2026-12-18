"""The app registering a phone for push notifications (docs/tasks/T35-push-notifications.md).

No sign-in is needed: members have no accounts. The phone sends its token from Firebase, its
branch and what the member turned on (live services, the daily message, events, notices). A staff member signed in to the app sends the same with
their app sign-in, which links the phone to it, so staff messages reach it while they stay signed
in. Nothing else about the phone or the person is kept.
"""
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from church_erp.accounts.app_sessions import SESSION_CLAIM, live_session
from church_erp.api.throttling import ClientAddressMixin
from church_erp.content.models import PushDevice
from church_erp.content.push import TOKEN_RE
from church_erp.core.models import Branch

# What a member can turn on; older versions of the app send only live and notices.
SWITCHES = ("live", "daily", "events", "notices")

BAD_TOKEN = "This phone's notification address isn't valid. Please try again."
BAD_BRANCH = "That branch wasn't found. Please choose your branch again."


class PushDeviceThrottle(ClientAddressMixin, SimpleRateThrottle):
    """Many phones can share one mobile network address, so this is generous."""

    scope = "push_device"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def _flag(value):
    return value is True or (isinstance(value, str) and value.lower() == "true")


def _token(request):
    token = request.data.get("token") if hasattr(request.data, "get") else None
    return token.strip() if isinstance(token, str) and TOKEN_RE.fullmatch(token.strip()) else None


class AppDeviceView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [*api_settings.DEFAULT_THROTTLE_CLASSES, PushDeviceThrottle]

    def post(self, request):
        token = _token(request)
        if token is None:
            return Response({"token": [BAD_TOKEN]}, status=status.HTTP_400_BAD_REQUEST)
        slug = request.data.get("branch") or ""
        branch = None
        if slug:
            branch = Branch.objects.filter(slug=str(slug)[:100], is_active=True).first()
            if branch is None:
                return Response({"branch": [BAD_BRANCH]}, status=status.HTTP_400_BAD_REQUEST)
        switches = {name: _flag(request.data.get(name)) for name in SWITCHES}
        session = None
        claim = request.auth.get(SESSION_CLAIM) if request.auth is not None and hasattr(request.auth, "get") else None
        if claim is not None:
            session = live_session(claim)
        if branch is None:
            switches = dict.fromkeys(SWITCHES, False)
        if not (any(switches.values()) or session):
            PushDevice.objects.filter(token=token).delete()
            return Response({"registered": False})
        PushDevice.objects.update_or_create(token=token, defaults={
            "branch": branch, **switches, "session": session, "last_seen_at": timezone.now(),
        })
        return Response({"registered": True, "branch": branch.slug if branch else "", **switches,
                         "staff": session is not None})


class AppDeviceForgetView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [*api_settings.DEFAULT_THROTTLE_CLASSES, PushDeviceThrottle]

    def post(self, request):
        token = _token(request)
        if token is not None:
            PushDevice.objects.filter(token=token).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
