"""Connecting a Facebook page, and Meta's callbacks (docs/design/SOCIAL.md, stage 2, T34).

GET  staff/<scope>/facebook/              whether the page is connected (whoever looks after the posts)
POST staff/<scope>/facebook/connect/      the address of Facebook's sign-in page (minister or national admin)
POST staff/<scope>/facebook/disconnect/   takes back planned posts and forgets the page (the same)
POST staff-facebook/connected/            finishes, with what Facebook sent back: {state, code} or {state, error}
POST staff-facebook/choices/              the pages to choose from: {key}
POST staff-facebook/choose/               connects the chosen page: {key, page_id}

POST facebook/deauthorize/                Meta: someone removed UPCZ from their Facebook account
POST facebook/data-deletion/              Meta: someone asked for their data to be deleted
GET  facebook/data-deletion/<code>/       what was done for that request (the website shows it)

<scope> is a branch's slug, or "national" for the national church's page.
"""
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from church_erp.accounts.auth_views import IsStaff
from church_erp.core.changes import record
from church_erp.core.models import Branch

from . import facebook_pages
from .models import FacebookDeletion, SocialPost
from .page_content import NATIONAL
from .social_posts import can_approve, can_write


def scope_name(branch):
    return branch.name if branch else "The national church"


def scope_slug(branch):
    return branch.slug if branch else NATIONAL


def status_of(user, branch):
    page = facebook_pages.page_for(branch)
    return {
        "set_up": facebook_pages.is_set_up(),
        "can_connect": facebook_pages.can_connect(user, branch),
        "connected": page is not None,
        "needs_connecting_again": bool(page and page.broken_at),
        "page_id": page.page_id if page else "",
        "page_name": page.page_name if page else "",
        "connected_by": page.connected_by_name if page else "",
        "connected_at": page.connected_at.isoformat() if page else None,
        "planned_there": SocialPost.objects.filter(branch=branch, facebook_state="scheduled").count() if page else 0,
    }


def problem_answer(problem):
    body = {"detail": problem.message, "code": problem.code}
    if problem.scope is not None:
        body["scope"] = scope_slug(problem.scope[0])
    return Response(body, status=problem.status)


class FacebookScopeBase(APIView):
    permission_classes = [IsStaff]
    manage = False

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        scope = kwargs["scope"]
        self.branch = None if scope == NATIONAL else get_object_or_404(Branch, slug=scope, is_active=True)
        user = request.user
        if not can_write(user, self.branch) and not can_approve(user, self.branch):
            raise PermissionDenied("You can't manage this branch's posts.")
        if self.manage and not facebook_pages.can_connect(user, self.branch):
            raise PermissionDenied(facebook_pages.NOT_ALLOWED)


class FacebookStatusView(FacebookScopeBase):
    def get(self, request, scope):
        return Response(status_of(request.user, self.branch))


class FacebookConnectView(FacebookScopeBase):
    manage = True

    def post(self, request, scope):
        try:
            url = facebook_pages.start(request.user, self.branch)
        except facebook_pages.ConnectProblem as problem:
            return problem_answer(problem)
        return Response({"url": url})


class FacebookDisconnectView(FacebookScopeBase):
    manage = True

    def post(self, request, scope):
        try:
            gone = facebook_pages.disconnect(self.branch)
        except facebook_pages.StillThere as problem:
            return Response({"detail": str(problem), "code": "still_there"}, status=503)
        if gone:
            record(request.user, "facebook", "disconnected", branch=self.branch,
                   target=gone.page_name or gone.page_id, target_id=self.branch.pk if self.branch else None)
        return Response(status_of(request.user, self.branch))


def connected_answer(request, page):
    branch = page.branch if not page.national else None
    record(request.user, "facebook", "connected", branch=branch, target=page.page_name or page.page_id,
           target_id=branch.pk if branch else None)
    return Response({"scope": scope_slug(branch), "scope_name": scope_name(branch), "page_name": page.page_name})


def body_of(request):
    return request.data if isinstance(request.data, dict) else {}


class FacebookConnectedView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        data = body_of(request)
        try:
            outcome = facebook_pages.finish(
                request.user, data.get("state"), code=str(data.get("code") or ""), error=str(data.get("error") or ""),
            )
        except facebook_pages.ConnectProblem as problem:
            return problem_answer(problem)
        if outcome[0] == "connected":
            return connected_answer(request, outcome[1])
        _, key, attempt = outcome
        branch = attempt.branch
        return Response({"scope": scope_slug(branch), "scope_name": scope_name(branch), "choose": key})


class FacebookChoicesView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        try:
            attempt = facebook_pages.choice_for(request.user, body_of(request).get("key"))
        except facebook_pages.ConnectProblem as problem:
            return problem_answer(problem)
        branch = attempt.branch
        return Response({"scope": scope_slug(branch), "scope_name": scope_name(branch), "pages": attempt.pages})


class FacebookChooseView(APIView):
    permission_classes = [IsStaff]

    def post(self, request):
        data = body_of(request)
        try:
            page = facebook_pages.choose(request.user, data.get("key"), str(data.get("page_id") or ""))
        except facebook_pages.ConnectProblem as problem:
            return problem_answer(problem)
        except facebook_pages.StillThere as problem:
            return Response({"detail": str(problem), "code": "still_there"}, status=503)
        return connected_answer(request, page)


# --- Meta's callbacks -----------------------------------------------------------------------------

def _signed_payload(request):
    return facebook_pages.read_signed_request(request.POST.get("signed_request"))


@csrf_exempt
@require_POST
def facebook_deauthorize(request):
    """Someone removed UPCZ from their Facebook account: the pages they connected are removed."""
    payload = _signed_payload(request)
    if payload is None:
        return JsonResponse({"detail": "This request isn't signed by Facebook."}, status=400)
    facebook_pages.forget_person(payload["user_id"])
    return JsonResponse({"ok": True})


@csrf_exempt
@require_POST
def facebook_data_deletion(request):
    """Someone asked Facebook for their data to be deleted: removes the pages they connected and
    answers with where they can look the request up, as Meta asks."""
    payload = _signed_payload(request)
    if payload is None:
        return JsonResponse({"detail": "This request isn't signed by Facebook."}, status=400)
    removed = facebook_pages.forget_person(payload["user_id"])
    code = facebook_pages.record_deletion(payload["user_id"], removed)
    from django.conf import settings
    return JsonResponse({"url": f"{settings.SITE_URL}/facebook-data-deletion?code={code}", "confirmation_code": code})


@require_GET
def facebook_data_deletion_status(request, code):
    found = FacebookDeletion.objects.filter(code=code[:40]).first()
    if found is None:
        return JsonResponse({"detail": "There is no deletion request with this code."}, status=404)
    return JsonResponse({"code": found.code, "requested_at": found.requested_at.isoformat(),
                         "pages_removed": found.pages_removed, "done": True})
