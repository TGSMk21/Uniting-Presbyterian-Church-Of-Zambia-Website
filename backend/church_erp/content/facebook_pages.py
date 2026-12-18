"""Posting to Facebook pages by themselves (docs/design/SOCIAL.md, stage 2, T34).

Connecting:
1. On the dashboard, the branch's minister (or a national admin, for any branch and for the
   national church) presses Connect. `start` makes a single-use attempt and the address of
   Facebook's sign-in page.
2. They sign in and allow UPCZ to list their pages and post to them. Facebook sends them back to
   the dashboard, which hands the answer to `finish`.
3. `finish` swaps the answer for a lasting permission and finds the pages they may post to. With
   one page, it is connected. With several, they choose one (`choose`). The page's own token is
   kept encrypted; the person's permission is forgotten once the page is chosen.

Posting: an approved post with Facebook words and a planned time is handed to the page with its
time (`sync`), and Facebook publishes it then, even while our server sleeps. A post planned for
the next few minutes goes out at once. If Facebook refuses it, or the page is disconnected, it
goes back to being shared from the phone, and the person who planned it is told. `check` runs
with the regular scheduled call: it marks posts Facebook has published, and hands over posts that
were waiting (planned too far ahead, or Facebook didn't answer).

Meta's callbacks: `forget_person` removes the pages a person connected when they remove UPCZ
from their Facebook account or ask Facebook to delete their data.

The app secret and every token stay on the server; none of Facebook's answers are logged.
"""
import base64
import hashlib
import hmac
import json
import logging
import secrets
from datetime import timedelta
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import FacebookConnectAttempt, FacebookDeletion, FacebookPage, SocialPost
from .social_posts import can_approve, picture_file, picture_source

logger = logging.getLogger(__name__)

GRAPH = "https://graph.facebook.com"
DIALOG = "https://www.facebook.com"
# Listing the person's pages, reading them (which posting needs) and posting to them.
SCOPES = ("pages_show_list", "pages_read_engagement", "pages_manage_posts")
# What a person must be allowed to do on a page for UPCZ to post there.
POSTING_TASK = "CREATE_CONTENT"
ATTEMPT_LIFETIME = timedelta(minutes=15)
TIMEOUT_SECONDS = 20
# Facebook schedules a post at least 10 minutes ahead. Sooner than this, it goes out at once.
SCHEDULE_MARGIN = timedelta(minutes=12)
# Meta's pages give 30 days (or more) as the furthest ahead; later posts wait for the regular check.
FURTHEST = timedelta(days=28)
# A post planned this long ago still goes out at once (approval took a moment); older is missed.
LATE_GRACE = timedelta(minutes=15)
# A planned post Facebook hasn't published this long after its time is given back to the phone.
GIVE_UP_AFTER = timedelta(hours=2)
CHECK_MAX = 50
BY_ITSELF = "Facebook, by itself"

# The words people see on the dashboard.
NOT_SET_UP = "Posting to Facebook isn't set up yet. The church's Meta app is still to be made and approved."
EXPIRED = "This sign-in has expired or was already used. Please start again from the Social posts page."
NOT_YOURS = "This sign-in was started by someone else. Please start again from the Social posts page."
DECLINED = "Facebook says permission wasn't given, so nothing was connected."
MISSING_PERMISSION = (
    "Please allow every permission on Facebook's page. Without them UPCZ can't post to the page. "
    "Connect again and leave them all switched on."
)
NO_PAGES = (
    "This Facebook account can't post to any page. Sign in with an account that is an admin or "
    "editor of the branch's page, and choose that page when Facebook asks which pages to allow."
)
FACEBOOK_DOWN = "Facebook didn't answer. Please try again in a few minutes."
NOT_ALLOWED = "Only the branch's minister or a national admin can connect its Facebook page."

# The words staff see on a post.
DIDNT_ANSWER = "Facebook didn't answer, so the post isn't planned there yet. UPCZ tries again in a few minutes."
REFUSED = "Facebook didn't take this post. Please share it from the phone instead."
NOT_POSTED = "Facebook didn't post this at its time. Please share it from the phone instead."
PAGE_BROKEN = "Facebook no longer accepts UPCZ's permission for the page, so please share this from the phone. The page needs connecting again."
STILL_THERE = (
    "Facebook didn't answer, so the post planned there couldn't be taken back. Nothing was changed. "
    "Please try again in a few minutes."
)

CODES = {
    NOT_SET_UP: "not_set_up", EXPIRED: "expired", NOT_YOURS: "not_yours", DECLINED: "declined",
    MISSING_PERMISSION: "missing_permission", NO_PAGES: "no_pages", FACEBOOK_DOWN: "facebook_down",
    NOT_ALLOWED: "not_allowed",
}


class ConnectProblem(Exception):
    def __init__(self, message, status=400, scope=None, code=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.scope = scope  # (branch, national) the attempt was for, when known
        self.code = code or CODES.get(message, "refused")


class NotConnected(Exception):
    """The page has no working connection: someone connects it again on the dashboard."""


class StillThere(Exception):
    """A post planned on Facebook couldn't be taken back, so the change asked for isn't made."""


class GraphError(Exception):
    """Facebook answered with an error. Only its numbers are kept, never its words."""

    def __init__(self, status, code=None, subcode=None):
        super().__init__(f"Facebook answered {status} (error {code}, {subcode})")
        self.status = status
        self.code = code
        self.subcode = subcode

    @property
    def passing(self):
        # Facebook busy or briefly unavailable: try again later.
        return self.status >= 500 or self.code in (1, 2, 4, 17, 32, 341, 613)

    @property
    def token_gone(self):
        # The token was removed or expired (190), or a permission was taken away (10, 200 to 299).
        return self.code == 190 or self.code == 10 or (self.code is not None and 200 <= self.code <= 299)

    @property
    def missing(self):
        # The object no longer exists (removed on Facebook itself).
        return self.code == 100 and self.subcode == 33


def is_set_up():
    return bool(settings.FACEBOOK_APP_ID and settings.FACEBOOK_APP_SECRET)


def can_connect(user, branch):
    """The branch's minister, or a national admin (also for the national church, `branch` None)."""
    return can_approve(user, branch)


def scope_filter(branch):
    return {"branch": branch} if branch is not None else {"national": True}


def page_for(branch):
    return FacebookPage.objects.filter(**scope_filter(branch)).first()


# --- Keeping tokens encrypted ---------------------------------------------------------------------

def _fernet():
    # A key of its own, made from the server's secret key, so no new secret needs looking after.
    # Changing DJANGO_SECRET_KEY means each page connects again.
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"upcz facebook page").derive(
        settings.SECRET_KEY.encode()
    )
    return Fernet(base64.urlsafe_b64encode(key))


def seal(token):
    return _fernet().encrypt(token.encode()).decode()


def unseal(sealed):
    try:
        return _fernet().decrypt(sealed.encode()).decode()
    except InvalidToken:
        raise NotConnected("The saved permission can't be read; connect again.")


def _hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


# --- Talking to Facebook --------------------------------------------------------------------------

def graph_url(path):
    return f"{GRAPH}/{settings.FACEBOOK_GRAPH_VERSION}/{path.lstrip('/')}"


def proof(token):
    """appsecret_proof: shows Facebook the call comes from UPCZ's server, not a stolen token."""
    return hmac.new(settings.FACEBOOK_APP_SECRET.encode(), token.encode(), hashlib.sha256).hexdigest()


def call(client, method, path, token=None, params=None, data=None, files=None):
    """One Graph API call. The token goes in a header, never in the address. Returns the JSON
    answer; raises GraphError for Facebook's errors and httpx.HTTPError when it didn't answer."""
    params = dict(params or {})
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
        params["appsecret_proof"] = proof(token)
    response = client.request(method, graph_url(path), params=params, data=data, files=files, headers=headers)
    try:
        body = response.json()
    except ValueError:
        body = {}
    error = body.get("error") if isinstance(body, dict) else None
    if response.status_code >= 400 or error:
        error = error if isinstance(error, dict) else {}
        raise GraphError(response.status_code, error.get("code"), error.get("error_subcode"))
    return body if isinstance(body, dict) else {}


def _client(client):
    return client or httpx.Client(timeout=TIMEOUT_SECONDS)


# --- Connecting -----------------------------------------------------------------------------------

def start(user, branch):
    """The address of Facebook's sign-in page for connecting `branch`'s page (None: national)."""
    if not is_set_up():
        raise ConnectProblem(NOT_SET_UP, status=503)
    if not can_connect(user, branch):
        raise ConnectProblem(NOT_ALLOWED, status=403)
    FacebookConnectAttempt.objects.filter(expires_at__lt=timezone.now() - timedelta(days=1)).delete()
    state = secrets.token_urlsafe(32)
    FacebookConnectAttempt.objects.create(
        state_hash=_hash(state), branch=branch, national=branch is None, user=user,
        expires_at=timezone.now() + ATTEMPT_LIFETIME,
    )
    return f"{DIALOG}/{settings.FACEBOOK_GRAPH_VERSION}/dialog/oauth?" + urlencode({
        "client_id": settings.FACEBOOK_APP_ID,
        "redirect_uri": settings.FACEBOOK_CONNECT_RETURN_URL,
        "state": state,
        "scope": ",".join(SCOPES),
        "response_type": "code",
        # Asks again for any permission the person switched off last time.
        "auth_type": "rerequest",
    })


def _scope_of(attempt):
    return attempt.branch, attempt.national


def _attempt_for(user, state):
    """The attempt `state` belongs to, used up now so it can't be used twice."""
    if not isinstance(state, str) or not state or len(state) > 200:
        raise ConnectProblem(EXPIRED)
    with transaction.atomic():
        attempt = (FacebookConnectAttempt.objects.select_for_update(of=("self",)).select_related("branch")
                   .filter(state_hash=_hash(state)).first())
        if attempt is None or attempt.used_at or attempt.expires_at <= timezone.now():
            raise ConnectProblem(EXPIRED)
        if attempt.user_id != user.pk:
            raise ConnectProblem(NOT_YOURS, status=403)
        attempt.used_at = timezone.now()
        attempt.save(update_fields=["used_at"])
    if not can_connect(user, attempt.branch):
        raise ConnectProblem(NOT_ALLOWED, status=403, scope=_scope_of(attempt))
    return attempt


def _pages(client, user_token):
    """[{id, name, access_token}] of the pages this person may post to."""
    answer = call(client, "GET", "me/accounts", token=user_token,
                  params={"fields": "id,name,access_token,tasks", "limit": 100})
    pages = []
    for row in answer.get("data") or []:
        if not isinstance(row, dict) or not row.get("id") or not row.get("access_token"):
            continue
        tasks = row.get("tasks")
        if isinstance(tasks, list) and POSTING_TASK not in tasks:
            continue
        pages.append({"id": str(row["id"])[:40], "name": str(row.get("name") or "")[:200],
                      "access_token": str(row["access_token"])})
    return pages


def finish(user, state, code="", error="", client=None):
    """Finishes connecting. Returns ("connected", FacebookPage) or ("choose", key, attempt)."""
    attempt = _attempt_for(user, state)
    scope = _scope_of(attempt)
    if error or not code:
        raise ConnectProblem(DECLINED, scope=scope)
    if not is_set_up():
        raise ConnectProblem(NOT_SET_UP, status=503, scope=scope)
    owns = client is None
    client = _client(client)
    try:
        try:
            short_lived = call(client, "GET", "oauth/access_token", params={
                "client_id": settings.FACEBOOK_APP_ID,
                "client_secret": settings.FACEBOOK_APP_SECRET,
                "redirect_uri": settings.FACEBOOK_CONNECT_RETURN_URL,
                "code": str(code)[:2000],
            }).get("access_token")
            if not short_lived:
                raise ConnectProblem(FACEBOOK_DOWN, status=502, scope=scope)
            # A lasting permission, so the pages' tokens don't run out.
            lasting = call(client, "GET", "oauth/access_token", params={
                "grant_type": "fb_exchange_token",
                "client_id": settings.FACEBOOK_APP_ID,
                "client_secret": settings.FACEBOOK_APP_SECRET,
                "fb_exchange_token": short_lived,
            }).get("access_token") or short_lived
            person = str(call(client, "GET", "me", token=lasting, params={"fields": "id"}).get("id") or "")[:40]
            granted = {
                row.get("permission") for row in call(client, "GET", "me/permissions", token=lasting).get("data") or []
                if isinstance(row, dict) and row.get("status") == "granted"
            }
            if not set(SCOPES) <= granted:
                raise ConnectProblem(MISSING_PERMISSION, scope=scope)
            pages = _pages(client, lasting)
        except GraphError as exc:
            logger.warning("Facebook connect: Facebook answered %s (error %s)", exc.status, exc.code)
            if exc.passing:
                raise ConnectProblem(FACEBOOK_DOWN, status=502, scope=scope)
            raise ConnectProblem(EXPIRED, scope=scope)
        except httpx.HTTPError as exc:
            logger.warning("Facebook connect: no answer from Facebook (%s)", exc.__class__.__name__)
            raise ConnectProblem(FACEBOOK_DOWN, status=502, scope=scope)
        if not pages:
            raise ConnectProblem(NO_PAGES, scope=scope)
        if len(pages) == 1:
            return "connected", _connect(attempt, user, pages[0], person, client)
        key = secrets.token_urlsafe(32)
        attempt.choice_hash = _hash(key)
        attempt.pages = [{"id": page["id"], "name": page["name"]} for page in pages]
        attempt.user_token = seal(lasting)
        attempt.facebook_user = person
        attempt.expires_at = timezone.now() + ATTEMPT_LIFETIME
        attempt.save(update_fields=["choice_hash", "pages", "user_token", "facebook_user", "expires_at"])
        return "choose", key, attempt
    finally:
        if owns:
            client.close()


def choice_for(user, key):
    """The attempt waiting for this person to choose a page."""
    if not isinstance(key, str) or not key or len(key) > 200:
        raise ConnectProblem(EXPIRED)
    attempt = (FacebookConnectAttempt.objects.select_related("branch")
               .filter(choice_hash=_hash(key)).exclude(choice_hash="").first())
    if attempt is None or attempt.chosen_at or attempt.expires_at <= timezone.now() or not attempt.user_token:
        raise ConnectProblem(EXPIRED)
    if attempt.user_id != user.pk:
        raise ConnectProblem(NOT_YOURS, status=403)
    if not can_connect(user, attempt.branch):
        raise ConnectProblem(NOT_ALLOWED, status=403, scope=_scope_of(attempt))
    return attempt


def choose(user, key, page_id, client=None):
    """Connects the page the person chose. Returns the FacebookPage."""
    with transaction.atomic():
        attempt = choice_for(user, key)
        attempt = FacebookConnectAttempt.objects.select_for_update(of=("self",)).select_related("branch").get(pk=attempt.pk)
        if attempt.chosen_at:
            raise ConnectProblem(EXPIRED)
        lasting = unseal(attempt.user_token)
        # Used up and forgotten now, whatever happens next.
        attempt.chosen_at, attempt.user_token = timezone.now(), ""
        attempt.save(update_fields=["chosen_at", "user_token"])
    scope = _scope_of(attempt)
    if str(page_id) not in {page["id"] for page in attempt.pages}:
        raise ConnectProblem("Please choose one of the pages listed.", scope=scope, code="refused")
    owns = client is None
    client = _client(client)
    try:
        try:
            pages = {page["id"]: page for page in _pages(client, lasting)}
        except (GraphError, httpx.HTTPError) as exc:
            logger.warning("Facebook connect: listing pages failed (%s)", exc.__class__.__name__)
            raise ConnectProblem(FACEBOOK_DOWN, status=502, scope=scope)
        if str(page_id) not in pages:
            raise ConnectProblem(NO_PAGES, scope=scope)
        return _connect(attempt, user, pages[str(page_id)], attempt.facebook_user, client)
    finally:
        if owns:
            client.close()


def _connect(attempt, user, page, person, client):
    branch, national = _scope_of(attempt)
    scope = (branch, national)
    elsewhere = FacebookPage.objects.filter(page_id=page["id"]).exclude(**scope_filter(branch)).select_related("branch").first()
    if elsewhere:
        where = elsewhere.branch.name if elsewhere.branch_id else "the national church"
        raise ConnectProblem(
            f"{page['name'] or 'This page'} is already connected to {where}. Each branch posts to its own page.",
            status=409, scope=scope, code="taken",
        )
    old = page_for(branch)
    if old and old.page_id != page["id"]:
        # Posts planned on the old page come back first, so nothing goes out twice.
        take_back_all(branch, client=client, page=old)
    with transaction.atomic():
        connected, _ = FacebookPage.objects.update_or_create(**scope_filter(branch), defaults={
            "national": national,
            "page_id": page["id"],
            "page_name": page["name"],
            "page_token": seal(page["access_token"]),
            "facebook_user": person or "",
            "connected_by": user,
            "connected_by_name": (user.get_full_name() or user.get_username())[:150],
            "connected_at": timezone.now(),
            "broken_at": None,
        })
    # Approved posts already planned now go to Facebook by themselves.
    hand_over_waiting(branch, client=client)
    return connected


def disconnect(branch, client=None):
    """Takes back the posts planned on the page and forgets it. Raises StillThere if Facebook
    didn't answer, so nothing planned there is left behind by mistake."""
    page = page_for(branch)
    if page is None:
        return None
    owns = client is None
    client = _client(client)
    try:
        take_back_all(branch, client=client, page=page)
    finally:
        if owns:
            client.close()
    page.delete()
    return page


# --- Posting --------------------------------------------------------------------------------------

def message_for(post):
    text = post.facebook_text.strip()
    if post.link and post.link not in text:
        text = f"{text}\n\n{post.link}" if text else post.link
    return text


def fingerprint(post):
    """What was handed over: the words, the picture and the time."""
    picture = picture_source(post)
    when = post.planned_for.isoformat() if post.planned_for else ""
    return _hash(json.dumps([message_for(post), list(picture) if picture else None, when]))


def wanted(post, page, now=None):
    """How the post should go to Facebook now: "now", "schedule", "later" or None."""
    if page is None or page.broken_at:
        return None
    if post.status != "approved" or not post.planned_for or not post.facebook_text.strip():
        return None
    if post.posted_facebook_at and post.facebook_state != "published":
        return None  # posted by hand
    now = now or timezone.now()
    if post.planned_for < now - LATE_GRACE:
        return None  # missed: a person decides
    if post.planned_for <= now + SCHEDULE_MARGIN:
        return "now"
    if post.planned_for > now + FURTHEST:
        return "later"
    return "schedule"


def _publish(client, page, post, when):
    """Hands the post to Facebook, to go out at `when` (None: now). Returns (object ID, post ID)."""
    token = unseal(page.page_token)
    data = {"published": "false" if when else "true"}
    if when:
        data["scheduled_publish_time"] = str(int(when.timestamp()))
    picture = picture_file(post)
    if picture:
        content, content_type = picture
        data["message"] = message_for(post)
        answer = call(client, "POST", f"{page.page_id}/photos", token=token, data=data,
                      files={"source": ("picture", content, content_type)})
        made = str(answer.get("id") or "")
        post_id = str(answer.get("post_id") or made)
        return (post_id or made)[:100], post_id[:100]
    data["message"] = message_for(post)
    if post.link:
        data["link"] = post.link
    answer = call(client, "POST", f"{page.page_id}/feed", token=token, data=data)
    made = str(answer.get("id") or "")[:100]
    return made, made


def _link(client, page, post_id):
    try:
        answer = call(client, "GET", post_id, token=unseal(page.page_token), params={"fields": "permalink_url"})
        url = str(answer.get("permalink_url") or "")
    except (GraphError, httpx.HTTPError, NotConnected):
        url = ""
    return (url if url.startswith("https://") else f"https://www.facebook.com/{post_id}")[:500]


def _page_broken(page):
    if page.broken_at is None:
        page.broken_at = timezone.now()
        page.save(update_fields=["broken_at"])
        from church_erp.workspace.notify import notify
        where = page.branch.name if page.branch_id else "the national church"
        notify([page.connected_by], "social",
               f"Facebook no longer accepts UPCZ's permission for {where}'s page. Please connect it again.",
               _social_link(page.branch), title="Facebook page")


def _social_link(branch):
    return f"/dashboard/social/{branch.slug if branch else 'national'}"


def _tell_planner(post, text, page=None):
    """Tells who planned the post, and who connected the page (usually the minister, who sees
    the dashboard's bell)."""
    from church_erp.workspace.notify import notify
    notify([post.planned_by or post.written_by, page.connected_by if page else None], "social",
           f"{post.title}: {text}", f"{_social_link(post.branch)}/{post.pk}", title="Facebook")


RESET = {"facebook_state": "", "facebook_object_id": "", "facebook_post_id": "", "facebook_url": "",
         "facebook_fingerprint": "", "facebook_problem": ""}


def _save(post, **fields):
    for key, value in fields.items():
        setattr(post, key, value)
    post.save(update_fields=list(fields) + ["updated_at"])


def _take_back(client, post, page):
    """Removes the post planned on Facebook. Returns False if Facebook didn't answer."""
    if post.facebook_state != "scheduled":
        return True
    if page is not None and post.facebook_object_id:
        try:
            call(client, "DELETE", post.facebook_object_id, token=unseal(page.page_token))
        except NotConnected:
            pass
        except GraphError as exc:
            if exc.token_gone:
                _page_broken(page)
            elif not exc.missing:
                logger.warning("Taking back Facebook post %s: Facebook answered %s (error %s)", post.pk, exc.status, exc.code)
                return False
        except httpx.HTTPError:
            return False
    _save(post, **RESET)
    return True


def take_back(post, client=None):
    """Before a change that stops the post going out as planned: removes it from Facebook.
    Raises StillThere when Facebook didn't answer."""
    if post.facebook_state != "scheduled":
        return
    owns = client is None
    client = _client(client)
    try:
        with transaction.atomic():
            fresh = SocialPost.objects.select_for_update().get(pk=post.pk)
            if not _take_back(client, fresh, page_for(fresh.branch)):
                raise StillThere(STILL_THERE)
    finally:
        if owns:
            client.close()
    post.refresh_from_db()


def take_back_all(branch, client, page):
    for post in SocialPost.objects.filter(branch=branch, facebook_state="scheduled"):
        if not _take_back(client, post, page):
            raise StillThere(STILL_THERE)


def sync(post, client=None):
    """Brings the post's Facebook side in line with the post. Never raises: what went wrong is
    kept on the post, in plain words, for staff."""
    owns = client is None
    client = _client(client)
    try:
        with transaction.atomic():
            post = SocialPost.objects.select_for_update(of=("self",)).select_related("branch").get(pk=post.pk)
            _sync(client, post)
    except SocialPost.DoesNotExist:
        pass
    except Exception:
        logger.exception("Handing post %s to Facebook failed", post.pk)
    finally:
        if owns:
            client.close()


def _sync(client, post):
    if post.facebook_state == "published":
        return
    page = page_for(post.branch)
    want = wanted(post, page)
    mark = fingerprint(post) if want else ""
    if post.facebook_state == "scheduled":
        if want in ("now", "schedule") and mark == post.facebook_fingerprint:
            return
        if not _take_back(client, post, page):
            _save(post, facebook_problem=STILL_THERE)
            return
    if post.facebook_state == "failed" and want and mark == post.facebook_fingerprint:
        return  # refused as it is; a change hands it over again
    if want in (None, "later"):
        if post.facebook_state or post.facebook_problem:
            _save(post, **RESET)
        return
    try:
        made, post_id = _publish(client, page, post, None if want == "now" else post.planned_for)
    except NotConnected:
        _page_broken(page)
        _save(post, **{**RESET, "facebook_problem": PAGE_BROKEN})
        return
    except GraphError as exc:
        logger.warning("Handing post %s to Facebook: Facebook answered %s (error %s)", post.pk, exc.status, exc.code)
        if exc.token_gone:
            _page_broken(page)
            _save(post, **{**RESET, "facebook_problem": PAGE_BROKEN})
            _tell_planner(post, PAGE_BROKEN, page)
        elif exc.passing:
            _save(post, **{**RESET, "facebook_problem": DIDNT_ANSWER})
        else:
            _save(post, **{**RESET, "facebook_state": "failed", "facebook_fingerprint": mark, "facebook_problem": REFUSED})
            _tell_planner(post, REFUSED, page)
        return
    except httpx.HTTPError:
        _save(post, **{**RESET, "facebook_problem": DIDNT_ANSWER})
        return
    if want == "now":
        _save(post, **{**RESET, "facebook_state": "published", "facebook_object_id": made, "facebook_post_id": post_id,
                       "facebook_url": _link(client, page, post_id), "facebook_fingerprint": mark,
                       "posted_facebook_at": timezone.now(), "posted_facebook_by_name": BY_ITSELF})
    else:
        _save(post, **{**RESET, "facebook_state": "scheduled", "facebook_object_id": made, "facebook_post_id": post_id,
                       "facebook_fingerprint": mark})


def hand_over_waiting(branch, client=None, limit=CHECK_MAX):
    """Hands over the scope's approved posts that are planned and not yet with Facebook."""
    now = timezone.now()
    rows = SocialPost.objects.filter(
        branch=branch, status="approved", facebook_state="", posted_facebook_at__isnull=True,
        planned_for__gte=now - LATE_GRACE, planned_for__lte=now + FURTHEST,
    ).exclude(facebook_text="").order_by("planned_for", "pk")[:limit]
    count = 0
    for post in rows:
        sync(post, client=client)
        count += 1
    return count


def check(client=None):
    """The regular check: marks what Facebook has published, gives back what it didn't, and hands
    over posts that were waiting. Returns counts."""
    owns = client is None
    client = _client(client)
    counts = {"published": 0, "given_back": 0, "handed_over": 0}
    now = timezone.now()
    try:
        due = (SocialPost.objects.filter(facebook_state="scheduled", planned_for__lte=now - timedelta(minutes=2))
               .select_related("branch").order_by("planned_for", "pk")[:CHECK_MAX])
        for post in due:
            page = page_for(post.branch)
            try:
                if page is None:
                    raise NotConnected("The page was disconnected.")
                answer = call(client, "GET", post.facebook_post_id, token=unseal(page.page_token),
                              params={"fields": "is_published,permalink_url"})
            except NotConnected:
                answer = {}
            except GraphError as exc:
                if exc.token_gone:
                    _page_broken(page)
                if exc.passing:
                    continue
                answer = {}
            except httpx.HTTPError:
                continue
            if answer.get("is_published"):
                url = str(answer.get("permalink_url") or "")
                _save(post, facebook_state="published", facebook_problem="",
                      facebook_url=(url if url.startswith("https://") else f"https://www.facebook.com/{post.facebook_post_id}")[:500],
                      posted_facebook_at=post.planned_for, posted_facebook_by_name=BY_ITSELF)
                counts["published"] += 1
            elif post.planned_for < now - GIVE_UP_AFTER:
                _save(post, **{**RESET, "facebook_state": "failed", "facebook_fingerprint": fingerprint(post),
                               "facebook_problem": NOT_POSTED})
                _tell_planner(post, NOT_POSTED, page)
                counts["given_back"] += 1
        for page in FacebookPage.objects.filter(broken_at__isnull=True).select_related("branch"):
            counts["handed_over"] += hand_over_waiting(page.branch if not page.national else None, client=client)
    finally:
        if owns:
            client.close()
    return counts


# --- Meta's callbacks -----------------------------------------------------------------------------

def _b64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def read_signed_request(signed):
    """The payload of Meta's signed_request, or None when it isn't signed with UPCZ's app secret."""
    if not is_set_up() or not isinstance(signed, str) or signed.count(".") != 1 or len(signed) > 4000:
        return None
    signature, payload = signed.split(".", 1)
    try:
        expected = hmac.new(settings.FACEBOOK_APP_SECRET.encode(), payload.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64(signature), expected):
            return None
        data = json.loads(_b64(payload))
    except (ValueError, TypeError):
        return None
    if not isinstance(data, dict) or str(data.get("algorithm", "")).upper() != "HMAC-SHA256" or not data.get("user_id"):
        return None
    return data


def forget_person(facebook_user, client=None):
    """Removes the pages this Facebook person connected, and their unfinished sign-ins. Posts
    planned on those pages are taken back where Facebook still allows it."""
    facebook_user = str(facebook_user)[:40]
    owns = client is None
    client = _client(client)
    removed = 0
    try:
        for page in FacebookPage.objects.filter(facebook_user=facebook_user).select_related("branch"):
            branch = page.branch if not page.national else None
            for post in SocialPost.objects.filter(branch=branch, facebook_state="scheduled"):
                if not _take_back(client, post, page):
                    _save(post, **{**RESET, "facebook_problem": PAGE_BROKEN})
            page.delete()
            removed += 1
    finally:
        if owns:
            client.close()
    FacebookConnectAttempt.objects.filter(facebook_user=facebook_user).delete()
    return removed


def record_deletion(facebook_user, removed):
    code = secrets.token_hex(10)
    FacebookDeletion.objects.create(code=code, facebook_user_hash=_hash(str(facebook_user)), pages_removed=removed)
    return code
