import hmac
import logging

from django.conf import settings
from django.http import Http404, HttpResponseForbidden, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from church_erp.ai_messages.generation import run_daily
from church_erp.content.tasks import sync_youtube_sermons
from church_erp.content.facebook_pages import check as check_facebook_posts
from church_erp.content.push import send_due
from church_erp.workspace.reminders import send_reminders
from church_erp.core.backups import make_backup
from church_erp.finance.giving import check_waiting_gifts
from church_erp.finance.payouts import check_sent_payouts, run_payouts
from church_erp.finance.lipila import is_configured

logger = logging.getLogger(__name__)

# The website host stops a request after 60 seconds; stop well before.
DAILY_MESSAGES_SECONDS = 25


def _token_ok(request):
    """For hosts without scheduled jobs (Render's free plan): an outside scheduler
    POSTs with the X-Sync-Token header. Off unless SYNC_TOKEN is set."""
    if not settings.SYNC_TOKEN:
        raise Http404
    token = request.headers.get("X-Sync-Token", "")
    return hmac.compare_digest(token.encode(), settings.SYNC_TOKEN.encode())


# Sending push notifications from the regular call stops after this, so the call stays short.
PUSH_SECONDS = 15


@csrf_exempt
@require_POST
def sync_youtube(request):
    """Run the YouTube sync, and check the posts planned on Facebook pages, on request. Calling
    it every 10 minutes also keeps a free Render service from sleeping."""
    if not _token_ok(request):
        return HttpResponseForbidden()
    result = sync_youtube_sermons()
    # The same regular call checks the posts planned on Facebook pages (T34).
    try:
        result["facebook"] = check_facebook_posts()
    except Exception:
        logger.exception("Checking the posts planned on Facebook failed")
        result["facebook"] = {"error": "The Facebook check failed; see the server's logs."}
    # Workspace reminders on the phone: the evening before a meeting, and work due (T40).
    try:
        result["reminders"] = send_reminders()
    except Exception:
        logger.exception("Making the workspace reminders failed")
        result["reminders"] = {"error": "Making the workspace reminders failed; see the server's logs."}
    # And sends the push notifications that are due, or were left over (T35).
    try:
        result["push"] = send_due(seconds=PUSH_SECONDS)
    except Exception:
        logger.exception("Sending push notifications failed")
        result["push"] = {"error": "Sending push notifications failed; see the server's logs."}
    return JsonResponse(result)


@csrf_exempt
@require_POST
def generate_daily_messages(request):
    """Read waiting sermons and write tomorrow's daily message drafts (Task 4.4).
    Each call works for at most 25 seconds; call it hourly and the next call
    carries on. Drafts are never published by this."""
    if not _token_ok(request):
        return HttpResponseForbidden()
    return JsonResponse(run_daily(budget_seconds=DAILY_MESSAGES_SECONDS))


@csrf_exempt
@require_POST
def backup_database(request):
    """Save tonight's database backup to the private bucket. Call it once a night.
    A failure answers 500, so the scheduler reports it."""
    if not _token_ok(request):
        return HttpResponseForbidden()
    try:
        return JsonResponse(make_backup())
    except Exception:
        logger.exception("The database backup failed")
        return JsonResponse({"error": "The backup failed; see the server's logs."}, status=500)


@csrf_exempt
@require_POST
def check_giving(request):
    """Ask Lipila about app gifts still waiting for an answer, in case a webhook
    went missing (docs/design/GIVING.md). Call it every 10 minutes."""
    if not _token_ok(request):
        return HttpResponseForbidden()
    if not is_configured():
        return JsonResponse({"checked": 0, "note": "Giving isn't open yet."})
    return JsonResponse({**check_waiting_gifts(), "payouts": check_sent_payouts()})


@csrf_exempt
@require_POST
def run_giving_payouts(request):
    """Send each branch its received gifts, then check the totals against Lipila
    (docs/design/GIVING.md). Call it once a day; a second call sends nothing new."""
    if not _token_ok(request):
        return HttpResponseForbidden()
    if not is_configured():
        return JsonResponse({"enabled": False, "note": "Giving isn't open yet."})
    return JsonResponse(run_payouts())
