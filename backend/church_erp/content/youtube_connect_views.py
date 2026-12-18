"""The dashboard's YouTube card for a branch (docs/design/STAFF-APP.md, T30).

GET  staff/<branch>/youtube/             whether the channel is connected (the branch's staff)
POST staff/<branch>/youtube/connect/     the address of Google's sign-in page (minister or national admin)
POST staff/<branch>/youtube/disconnect/  forget Google's permission (minister or national admin)
POST staff-youtube/connected/            finish, with what Google sent back: {state, code} or {state, error}
"""
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from church_erp.accounts.auth_views import IsStaff
from church_erp.core.changes import record
from church_erp.core.models import Branch

from . import youtube_connect
from .models import YouTubeConnection
from .page_content import can_edit


def status_of(user, branch):
    connection = YouTubeConnection.objects.filter(branch=branch).first()
    return {
        "set_up": youtube_connect.is_set_up(),
        "can_connect": youtube_connect.can_connect(user, branch),
        "connected": connection is not None,
        "needs_connecting_again": bool(connection and connection.broken_at),
        "channel_id": connection.channel_id if connection else "",
        "channel_title": connection.channel_title if connection else "",
        "connected_by": connection.connected_by_name if connection else "",
        "connected_at": connection.connected_at.isoformat() if connection else None,
        # The channel the sync reads, which a national admin may also have typed in by hand.
        "youtube_channel_id": branch.youtube_channel_id,
    }


class BranchYouTubeBase(APIView):
    permission_classes = [IsStaff]
    manage = False

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.branch = get_object_or_404(Branch, slug=kwargs["scope"], is_active=True)
        if not can_edit(request.user, self.branch):
            raise PermissionDenied("You can't manage this branch.")
        if self.manage and not youtube_connect.can_connect(request.user, self.branch):
            raise PermissionDenied("Only the branch's minister or a national admin can connect its YouTube channel.")


class BranchYouTubeView(BranchYouTubeBase):
    def get(self, request, scope):
        return Response(status_of(request.user, self.branch))


class BranchYouTubeConnectView(BranchYouTubeBase):
    manage = True

    def post(self, request, scope):
        try:
            url = youtube_connect.start(request.user, self.branch)
        except youtube_connect.ConnectProblem as problem:
            return Response({"detail": problem.message, "code": problem.code}, status=problem.status)
        return Response({"url": url})


class BranchYouTubeDisconnectView(BranchYouTubeBase):
    manage = True

    def post(self, request, scope):
        gone = youtube_connect.disconnect(self.branch)
        if gone:
            record(request.user, "youtube", "disconnected", branch=self.branch,
                   target=gone.channel_title or gone.channel_id, target_id=self.branch.pk)
        return Response(status_of(request.user, self.branch))


class YouTubeConnectedView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        try:
            connection = youtube_connect.finish(
                request.user, data.get("state"), code=str(data.get("code") or ""), error=str(data.get("error") or ""),
            )
        except youtube_connect.ConnectProblem as problem:
            body = {"detail": problem.message, "code": problem.code}
            if problem.branch is not None:
                body["branch"] = problem.branch.slug
            return Response(body, status=problem.status)
        record(request.user, "youtube", "connected", branch=connection.branch,
               target=connection.channel_title or connection.channel_id, target_id=connection.branch.pk)
        return Response({
            "branch": connection.branch.slug,
            "branch_name": connection.branch.name,
            "channel_title": connection.channel_title,
            "channel_id": connection.channel_id,
        })
