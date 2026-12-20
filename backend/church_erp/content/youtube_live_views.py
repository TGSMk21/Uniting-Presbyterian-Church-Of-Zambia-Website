"""The app's Go live screen (docs/design/STAFF-APP.md, T31).

GET  staff/<branch>/live/                whether this person may go live, the channel, and a service already running
POST staff/<branch>/live/start/          start one: {title, privacy} -> the service and where the phone sends it
GET  staff/<branch>/live/<id>/           a service, with what YouTube shows (waiting, starting, live, ended)
POST staff/<branch>/live/<id>/resume/    where to send it again, to continue a service already running
POST staff/<branch>/live/<id>/end/       end it on YouTube

Errors are {"detail", "code"}; "already_live" also has "current", the service running.
"""
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from church_erp.accounts.auth_views import IsStaff
from church_erp.core.changes import record
from church_erp.core.models import Branch

from . import live_facebook, youtube_connect
from .models import LiveBroadcast, YouTubeConnection
from .push import queue_live
from .social_posts import post_for_live
from .youtube_live import (
    DESTINATIONS, NOT_ALLOWED, PRIVACY, LiveProblem, can_end, can_go_live, clean_title, end, live_states,
    open_broadcast, resume, start, youtube_state,
)


def broadcast_data(user, broadcast):
    return {
        "id": broadcast.pk,
        "title": broadcast.title,
        "privacy": broadcast.privacy,
        "destination": broadcast.destination,
        "watch_url": broadcast.watch_url,
        "facebook_watch_url": broadcast.facebook_watch_url,
        "started_by": broadcast.started_by_name,
        "started_at": broadcast.started_at.isoformat(),
        "ended_at": broadcast.ended_at.isoformat() if broadcast.ended_at else None,
        "yours": broadcast.started_by_id == user.pk,
    }


def problem_answer(user, problem):
    body = {"detail": problem.message, "code": problem.code}
    if problem.current is not None:
        body["current"] = broadcast_data(user, problem.current)
    return Response(body, status=problem.status)


def with_ingest(data, ingest, status=200):
    # The address holds the stream's key: for this phone only, never kept along the way.
    response = Response({**data, "ingest_url": ingest.url}, status=status)
    response["Cache-Control"] = "no-store"
    return response


class LiveBase(APIView):
    permission_classes = [IsStaff]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.branch = get_object_or_404(Branch, slug=kwargs["scope"], is_active=True)
        if not can_end(request.user, self.branch):
            raise LiveProblem(NOT_ALLOWED, 403, "not_allowed")

    def handle_exception(self, exc):
        if isinstance(exc, LiveProblem):
            return problem_answer(self.request.user, exc)
        return super().handle_exception(exc)

    def broadcast(self, pk):
        return get_object_or_404(LiveBroadcast, pk=pk, branch=self.branch)


class LiveStatusView(LiveBase):
    def get(self, request, scope):
        connection = YouTubeConnection.objects.filter(branch=self.branch).first()
        current = open_broadcast(self.branch)
        return Response({
            "branch": {"slug": self.branch.slug, "name": self.branch.name},
            "can_go_live": can_go_live(request.user, self.branch),
            "set_up": youtube_connect.is_set_up(),
            "connected": connection is not None and not connection.broken_at,
            "needs_connecting_again": bool(connection and connection.broken_at),
            "channel_title": connection.channel_title if connection else "",
            "facebook": live_facebook.facebook_status(self.branch),
            "relay": {"set_up": live_facebook.relay_is_set_up()},
            "current": broadcast_data(request.user, current) if current else None,
        })


class LiveStartView(LiveBase):
    def post(self, request, scope):
        title, problem = clean_title(request.data.get("title"))
        privacy = request.data.get("privacy", "public")
        destination = request.data.get("destination", "youtube")
        errors = {}
        if problem:
            errors["title"] = [problem]
        if privacy not in PRIVACY:
            errors["privacy"] = ["Please choose who can watch."]
        if destination not in DESTINATIONS:
            errors["destination"] = ["Please choose where to go live."]
        if errors:
            return Response(errors, status=400)
        broadcast, ingest = start(request.user, self.branch, title, privacy, destination=destination)
        record(request.user, "live", "started", branch=self.branch, target=broadcast.title, target_id=broadcast.pk)
        post_for_live(broadcast, request.user)
        return with_ingest(broadcast_data(request.user, broadcast), ingest, status=201)


class LiveDetailView(LiveBase):
    def get(self, request, scope, pk):
        broadcast = self.broadcast(pk)
        data = broadcast_data(request.user, broadcast)
        if broadcast.ended_at is None:
            if broadcast.facebook_video_id:
                yt, fb = live_states(broadcast)
            else:
                yt, fb = youtube_state(broadcast), None
            if yt is not None:
                data["youtube"] = yt
            if fb is not None:
                data["facebook"] = fb
            # When the stream is live on either platform, members who asked are told (T35).
            if (yt and yt["stage"] == "live") or (fb and fb["stage"] == "live"):
                live_ref = broadcast.broadcast_id or f"fb-{broadcast.facebook_video_id}"
                queue_live(broadcast.branch, live_ref, broadcast.title, broadcast.privacy)
            data["facebook_watch_url"] = broadcast.facebook_watch_url
            data["ended_at"] = broadcast.ended_at.isoformat() if broadcast.ended_at else None
        return Response(data)


class LiveResumeView(LiveBase):
    def post(self, request, scope, pk):
        broadcast = self.broadcast(pk)
        ingest = resume(request.user, broadcast)
        return with_ingest(broadcast_data(request.user, broadcast), ingest)


class LiveEndView(LiveBase):
    def post(self, request, scope, pk):
        broadcast = self.broadcast(pk)
        was_open = broadcast.ended_at is None
        end(request.user, broadcast)
        if was_open:
            record(request.user, "live", "ended", branch=self.branch, target=broadcast.title, target_id=broadcast.pk)
        return Response(broadcast_data(request.user, broadcast))
