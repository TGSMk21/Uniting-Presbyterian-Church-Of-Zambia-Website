"""Posting to Facebook pages by themselves (docs/design/SOCIAL.md, stage 2, T34).

Facebook is never called: FakeFacebook answers as the Graph API does, as far as UPCZ uses it."""
import base64
import hashlib
import hmac
import json
from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import httpx
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from church_erp.content import facebook_pages
from church_erp.content.models import FacebookConnectAttempt, FacebookDeletion, FacebookPage, SocialPost
from church_erp.core.models import StaffChange
from church_erp.workspace.models import Notification

from .test_social_posts import PostsTestCase, jpeg, posts_url

SECRET = "app-s3cret"
RETURN = "https://site.example/dashboard/facebook/connected"
VERSION = "v26.0"
PAGE = {"id": "111", "name": "UPCZ Alpha", "access_token": "page-token-1", "tasks": ["CREATE_CONTENT", "MANAGE"]}
OTHER_PAGE = {"id": "222", "name": "Alpha Youth", "access_token": "page-token-2", "tasks": ["CREATE_CONTENT"]}
READ_ONLY_PAGE = {"id": "333", "name": "Somebody else's page", "access_token": "page-token-3", "tasks": ["ANALYZE"]}
# The real client, kept before facebook_pages' httpx.Client is swapped for the fake's.
REAL_CLIENT = httpx.Client
ALL_GRANTED = [{"permission": name, "status": "granted"} for name in facebook_pages.SCOPES]


def graph_error(status, code, subcode=None):
    error = {"message": "words we never keep", "type": "OAuthException", "code": code}
    if subcode:
        error["error_subcode"] = subcode
    return httpx.Response(status, json={"error": error})


class FakeFacebook:
    """Facebook's Graph API, as far as connecting and posting use it."""

    def __init__(self, pages=None, permissions=None, down=False):
        self.pages = [PAGE] if pages is None else pages
        self.permissions = ALL_GRANTED if permissions is None else permissions
        self.down = down
        self.code_answer = None  # an httpx.Response for the code swap
        self.post_answer = None  # an httpx.Response for posting
        self.delete_answer = None  # an httpx.Response for taking back
        self.read_answer = None  # an httpx.Response for checking a post
        self.published = {}  # post ID -> is_published
        self.requests = []
        self.made = 0

    def handler(self, request):
        self.requests.append(request)
        if self.down:
            raise httpx.ConnectTimeout("no answer", request=request)
        path = request.url.path
        assert path.startswith(f"/{VERSION}/"), path
        path = path[len(VERSION) + 2:]
        query = parse_qs(request.url.query.decode())
        token = request.headers.get("Authorization", "").removeprefix("Bearer ")
        if token:
            # Every call with a token proves it comes from UPCZ's server, and the token stays out of the address.
            expected = hmac.new(SECRET.encode(), token.encode(), hashlib.sha256).hexdigest()
            assert query["appsecret_proof"] == [expected]
            assert token not in str(request.url)
        if path == "oauth/access_token":
            assert query["client_secret"] == [SECRET]
            if "fb_exchange_token" in query:
                assert query["fb_exchange_token"] == ["short-1"]
                return httpx.Response(200, json={"access_token": "lasting-1", "token_type": "bearer"})
            assert query["redirect_uri"] == [RETURN]
            return self.code_answer or httpx.Response(200, json={"access_token": "short-1"})
        if path == "me":
            assert token == "lasting-1"
            return httpx.Response(200, json={"id": "fb-person-1"})
        if path == "me/permissions":
            return httpx.Response(200, json={"data": self.permissions})
        if path == "me/accounts":
            assert token == "lasting-1"
            return httpx.Response(200, json={"data": self.pages})
        if request.method == "POST" and (path.endswith("/feed") or path.endswith("/photos")):
            assert token in {page["access_token"] for page in self.pages}
            if self.post_answer is not None:
                return self.post_answer
            self.made += 1
            page_id = path.split("/")[0]
            if path.endswith("/photos"):
                return httpx.Response(200, json={"id": f"photo-{self.made}", "post_id": f"{page_id}_{self.made}"})
            return httpx.Response(200, json={"id": f"{page_id}_{self.made}"})
        if request.method == "DELETE":
            return self.delete_answer or httpx.Response(200, json={"success": True})
        if request.method == "GET":
            if self.read_answer is not None:
                return self.read_answer
            return httpx.Response(200, json={
                "id": path, "permalink_url": f"https://www.facebook.com/{path}",
                "is_published": self.published.get(path, False),
            })
        return httpx.Response(404, json={})

    def client(self, **_kwargs):
        return REAL_CLIENT(transport=httpx.MockTransport(self.handler))

    def posts(self):
        return [r for r in self.requests if r.method == "POST" and r.url.path.endswith(("/feed", "/photos"))]

    def deletes(self):
        return [r for r in self.requests if r.method == "DELETE"]

    def form(self, request):
        return parse_qs(request.content.decode())


def signed(payload, secret=SECRET):
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    signature = hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(signature).decode().rstrip("=") + "." + body


def status_url(scope="alpha"):
    return reverse("staff-facebook", args=[scope])


def connect_url(scope="alpha"):
    return reverse("staff-facebook-connect", args=[scope])


def disconnect_url(scope="alpha"):
    return reverse("staff-facebook-disconnect", args=[scope])


CONNECTED = reverse("staff-facebook-connected")
CHOICES = reverse("staff-facebook-choices")
CHOOSE = reverse("staff-facebook-choose")


@override_settings(FACEBOOK_APP_ID="app-1", FACEBOOK_APP_SECRET=SECRET, FACEBOOK_GRAPH_VERSION=VERSION,
                   FACEBOOK_CONNECT_RETURN_URL=RETURN)
class FacebookTestCase(PostsTestCase):
    def setUp(self):
        super().setUp()
        self.facebook = FakeFacebook()
        patcher = mock.patch("church_erp.content.facebook_pages.httpx.Client", side_effect=self.facebook.client)
        patcher.start()
        self.addCleanup(patcher.stop)

    def begin(self, scope="alpha", user=None):
        self.as_user(user or self.minister)
        response = self.client.post(connect_url(scope))
        self.assertEqual(response.status_code, 200, response.data)
        query = parse_qs(urlsplit(response.data["url"]).query)
        return response.data["url"], {key: values[0] for key, values in query.items()}

    def come_back(self, state, code="code-1", **extra):
        return self.client.post(CONNECTED, {"state": state, "code": code, **extra}, format="json")

    def connect(self, scope="alpha", user=None):
        _, query = self.begin(scope, user)
        response = self.come_back(query["state"])
        self.assertEqual(response.status_code, 200, response.data)
        return FacebookPage.objects.get(page_id=PAGE["id"])

    def connected_page(self, branch=None, page=PAGE, **extra):
        branch = self.alpha if branch is None else branch
        return FacebookPage.objects.create(
            branch=branch, page_id=page["id"], page_name=page["name"], page_token=facebook_pages.seal(page["access_token"]),
            facebook_user="fb-person-1", connected_by=self.minister, connected_by_name="Mary Banda",
            connected_at=timezone.now(), **extra,
        )

    def planned(self, days=2, **extra):
        return self.approved(planned_for=timezone.now() + timedelta(days=days), planned_by=self.editor,
                             planned_by_name="Peter Mwale", link="https://upcz.example/alpha", **extra)

    def scheduled(self, **extra):
        post = self.planned(**extra)
        facebook_pages.sync(post)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "scheduled")
        self.facebook.requests.clear()
        return post

    def notes(self, user):
        return list(Notification.objects.filter(person=user, kind="social").values_list("text", flat=True))


class ConnectTests(FacebookTestCase):
    def test_the_minister_gets_facebooks_sign_in_page_with_a_one_time_state(self):
        url, query = self.begin()
        self.assertTrue(url.startswith(f"https://www.facebook.com/{VERSION}/dialog/oauth?"))
        self.assertEqual(query["client_id"], "app-1")
        self.assertEqual(query["redirect_uri"], RETURN)
        self.assertEqual(query["scope"], "pages_show_list,pages_read_engagement,pages_manage_posts")
        self.assertEqual(query["auth_type"], "rerequest")
        attempt = FacebookConnectAttempt.objects.get()
        self.assertEqual((attempt.branch, attempt.national, attempt.user), (self.alpha, False, self.minister))
        self.assertEqual(attempt.state_hash, hashlib.sha256(query["state"].encode()).hexdigest())
        self.assertNotIn(SECRET, url)

    def test_one_page_is_connected_with_its_token_kept_encrypted(self):
        page = self.connect()
        self.assertEqual((page.branch, page.national, page.page_name), (self.alpha, False, "UPCZ Alpha"))
        self.assertEqual(page.facebook_user, "fb-person-1")
        self.assertEqual(page.connected_by, self.minister)
        self.assertNotIn("page-token-1", page.page_token)
        self.assertEqual(facebook_pages.unseal(page.page_token), "page-token-1")
        self.assertEqual(StaffChange.objects.get(section="facebook").action, "connected")
        status = self.client.get(status_url()).data
        self.assertTrue(status["connected"])
        self.assertEqual((status["page_name"], status["connected_by"]), ("UPCZ Alpha", "Mary Banda"))
        self.assertNotIn("page_token", status)

    def test_the_answer_says_where_it_was_connected(self):
        _, query = self.begin()
        response = self.come_back(query["state"])
        self.assertEqual(response.data, {"scope": "alpha", "scope_name": "Alpha", "page_name": "UPCZ Alpha"})

    def test_pages_the_person_cannot_post_to_are_left_out(self):
        self.facebook.pages = [PAGE, READ_ONLY_PAGE]
        self.connect()
        self.assertEqual(FacebookPage.objects.count(), 1)

    def test_with_several_pages_the_person_chooses_one(self):
        self.facebook.pages = [PAGE, OTHER_PAGE]
        _, query = self.begin()
        response = self.come_back(query["state"])
        self.assertEqual(response.status_code, 200, response.data)
        key = response.data["choose"]
        self.assertEqual(response.data["scope"], "alpha")
        self.assertFalse(FacebookPage.objects.exists())
        attempt = FacebookConnectAttempt.objects.get()
        self.assertNotIn("lasting-1", attempt.user_token)
        self.assertEqual(attempt.choice_hash, hashlib.sha256(key.encode()).hexdigest())

        choices = self.client.post(CHOICES, {"key": key}, format="json")
        self.assertEqual(choices.data["pages"], [{"id": "111", "name": "UPCZ Alpha"}, {"id": "222", "name": "Alpha Youth"}])
        chosen = self.client.post(CHOOSE, {"key": key, "page_id": "222"}, format="json")
        self.assertEqual(chosen.status_code, 200, chosen.data)
        self.assertEqual(chosen.data["page_name"], "Alpha Youth")
        page = FacebookPage.objects.get()
        self.assertEqual(facebook_pages.unseal(page.page_token), "page-token-2")
        # The person's own permission is forgotten once the page is chosen, and the key is used up.
        attempt.refresh_from_db()
        self.assertEqual(attempt.user_token, "")
        again = self.client.post(CHOOSE, {"key": key, "page_id": "111"}, format="json")
        self.assertEqual((again.status_code, again.data["code"]), (400, "expired"))

    def test_only_a_listed_page_can_be_chosen(self):
        self.facebook.pages = [PAGE, OTHER_PAGE]
        _, query = self.begin()
        key = self.come_back(query["state"]).data["choose"]
        response = self.client.post(CHOOSE, {"key": key, "page_id": "999"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(FacebookPage.objects.exists())

    def test_someone_else_cannot_choose_for_them(self):
        self.facebook.pages = [PAGE, OTHER_PAGE]
        _, query = self.begin()
        key = self.come_back(query["state"]).data["choose"]
        self.as_user(self.superuser)
        response = self.client.post(CHOICES, {"key": key}, format="json")
        self.assertEqual((response.status_code, response.data["code"]), (403, "not_yours"))

    def test_a_state_works_once(self):
        _, query = self.begin()
        self.come_back(query["state"])
        response = self.come_back(query["state"])
        self.assertEqual((response.status_code, response.data["code"]), (400, "expired"))

    def test_an_old_state_has_expired(self):
        _, query = self.begin()
        FacebookConnectAttempt.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        response = self.come_back(query["state"])
        self.assertEqual(response.data["code"], "expired")
        self.assertFalse(FacebookPage.objects.exists())

    def test_a_made_up_state_is_refused(self):
        self.as_user(self.minister)
        self.assertEqual(self.come_back("made-up").data["code"], "expired")

    def test_a_state_started_by_someone_else_is_refused(self):
        _, query = self.begin()
        self.as_user(self.superuser)
        response = self.come_back(query["state"])
        self.assertEqual((response.status_code, response.data["code"]), (403, "not_yours"))

    def test_declining_on_facebook_connects_nothing(self):
        _, query = self.begin()
        response = self.come_back(query["state"], code="", error="access_denied")
        self.assertEqual((response.data["code"], response.data["scope"]), ("declined", "alpha"))
        self.assertEqual(self.facebook.requests, [])

    def test_every_permission_is_needed(self):
        self.facebook.permissions = ALL_GRANTED[:2] + [{"permission": "pages_manage_posts", "status": "declined"}]
        _, query = self.begin()
        response = self.come_back(query["state"])
        self.assertEqual(response.data["code"], "missing_permission")
        self.assertFalse(FacebookPage.objects.exists())

    def test_an_account_with_no_pages_says_so(self):
        self.facebook.pages = [READ_ONLY_PAGE]
        _, query = self.begin()
        self.assertEqual(self.come_back(query["state"]).data["code"], "no_pages")

    def test_facebook_not_answering_says_try_again(self):
        _, query = self.begin()
        self.facebook.down = True
        response = self.come_back(query["state"])
        self.assertEqual((response.status_code, response.data["code"]), (502, "facebook_down"))

    def test_a_refused_code_says_start_again(self):
        _, query = self.begin()
        self.facebook.code_answer = graph_error(400, 100)
        self.assertEqual(self.come_back(query["state"]).data["code"], "expired")

    def test_a_page_connected_to_another_branch_is_refused(self):
        self.connected_page(branch=self.beta)
        _, query = self.begin()
        response = self.come_back(query["state"])
        self.assertEqual((response.status_code, response.data["code"]), (409, "taken"))
        self.assertIn("already connected to Beta", response.data["detail"])
        self.assertEqual(FacebookPage.objects.get().branch, self.beta)

    def test_connecting_another_page_takes_back_posts_planned_on_the_old_one(self):
        self.connected_page(page=OTHER_PAGE)
        self.facebook.pages = [OTHER_PAGE]
        post = self.scheduled()
        self.facebook.pages = [PAGE]
        self.connect()
        post.refresh_from_db()
        self.assertEqual(len(self.facebook.deletes()), 1)
        # And it is handed to the new page instead.
        self.assertEqual(post.facebook_state, "scheduled")
        self.assertTrue(post.facebook_post_id.startswith("111_"))
        self.assertEqual(FacebookPage.objects.get().page_id, "111")

    def test_connecting_hands_over_posts_already_approved_and_planned(self):
        post = self.planned()
        self.connect()
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "scheduled")

    def test_connecting_again_mends_a_broken_page(self):
        self.connected_page(broken_at=timezone.now())
        page = self.connect()
        self.assertIsNone(page.broken_at)

    def test_it_waits_until_the_meta_app_is_set_up(self):
        self.as_user(self.minister)
        with override_settings(FACEBOOK_APP_ID="", FACEBOOK_APP_SECRET=""):
            response = self.client.post(connect_url())
            status = self.client.get(status_url()).data
        self.assertEqual((response.status_code, response.data["code"]), (503, "not_set_up"))
        self.assertFalse(status["set_up"])


class WhoMayConnectTests(FacebookTestCase):
    def test_content_editors_see_the_card_but_cannot_connect(self):
        self.as_user(self.editor)
        response = self.client.get(status_url())
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["can_connect"])
        self.assertEqual(self.client.post(connect_url()).status_code, 403)
        self.assertEqual(self.client.post(disconnect_url()).status_code, 403)

    def test_the_media_team_cannot_connect(self):
        self.as_user(self.media)
        self.assertEqual(self.client.post(connect_url()).status_code, 403)

    def test_another_branchs_minister_cannot_even_look(self):
        self.as_user(self.other_minister)
        self.assertEqual(self.client.get(status_url()).status_code, 403)
        self.assertEqual(self.client.post(connect_url()).status_code, 403)

    def test_people_who_dont_look_after_posts_cannot_look(self):
        for user in (self.elder, self.finance):
            self.as_user(user)
            self.assertEqual(self.client.get(status_url()).status_code, 403, user.username)

    def test_national_admins_connect_any_branch_and_the_national_page(self):
        self.begin("beta", user=self.superuser)
        _, query = self.begin("national", user=self.superuser)
        response = self.come_back(query["state"])
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["scope"], "national")
        page = FacebookPage.objects.get()
        self.assertEqual((page.branch, page.national), (None, True))
        self.assertTrue(self.client.get(status_url("national")).data["connected"])

    def test_only_a_national_admin_connects_the_national_page(self):
        for user in (self.minister, self.editor):
            self.as_user(user)
            self.assertEqual(self.client.post(connect_url("national")).status_code, 403, user.username)

    def test_losing_the_role_before_coming_back_stops_it(self):
        _, query = self.begin()
        self.minister.role = "content_editor"
        self.minister.save(update_fields=["role"])
        response = self.come_back(query["state"])
        self.assertEqual((response.status_code, response.data["code"]), (403, "not_allowed"))
        self.assertFalse(FacebookPage.objects.exists())


class DisconnectTests(FacebookTestCase):
    def test_disconnecting_takes_back_planned_posts_then_forgets_the_page(self):
        self.connected_page()
        post = self.scheduled()
        self.as_user(self.minister)
        response = self.client.post(disconnect_url())
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(response.data["connected"])
        self.assertFalse(FacebookPage.objects.exists())
        self.assertEqual(len(self.facebook.deletes()), 1)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "")
        self.assertEqual(StaffChange.objects.get(section="facebook").action, "disconnected")

    def test_when_facebook_doesnt_answer_nothing_is_disconnected(self):
        self.connected_page()
        post = self.scheduled()
        self.facebook.down = True
        self.as_user(self.minister)
        response = self.client.post(disconnect_url())
        self.assertEqual((response.status_code, response.data["code"]), (503, "still_there"))
        self.assertTrue(FacebookPage.objects.exists())
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "scheduled")


class HandingOverTests(FacebookTestCase):
    def setUp(self):
        super().setUp()
        self.page = self.connected_page()

    def test_approving_a_planned_post_hands_it_to_facebook_with_its_time(self):
        post = self.post(status="waiting", planned_for=timezone.now() + timedelta(days=2), planned_by=self.editor,
                         link="https://upcz.example/alpha")
        self.as_user(self.minister)
        response = self.act("approve", post.pk)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["facebook_state"], "scheduled")
        self.assertTrue(response.data["facebook_by_itself"])
        self.assertEqual(response.data["stage"], "planned")
        [request] = self.facebook.posts()
        self.assertEqual(request.url.path, f"/{VERSION}/111/feed")
        form = self.facebook.form(request)
        self.assertEqual(form["published"], ["false"])
        self.assertEqual(form["scheduled_publish_time"], [str(int(post.planned_for.timestamp()))])
        self.assertEqual(form["message"], ["Come\n\nhttps://upcz.example/alpha"])
        self.assertEqual(form["link"], ["https://upcz.example/alpha"])
        post.refresh_from_db()
        self.assertEqual(post.facebook_post_id, "111_1")
        self.assertIsNone(post.posted_facebook_at)

    def test_a_link_already_in_the_words_is_not_added_twice(self):
        post = self.planned(facebook_text="Come. https://upcz.example/alpha")
        self.assertEqual(facebook_pages.message_for(post), "Come. https://upcz.example/alpha")

    def test_a_post_planned_for_the_next_few_minutes_goes_out_at_once(self):
        post = self.approved(planned_for=timezone.now() + timedelta(minutes=5), planned_by=self.editor)
        facebook_pages.sync(post)
        post.refresh_from_db()
        form = self.facebook.form(self.facebook.posts()[0])
        self.assertEqual(form["published"], ["true"])
        self.assertNotIn("scheduled_publish_time", form)
        self.assertEqual(post.facebook_state, "published")
        self.assertEqual(post.facebook_url, "https://www.facebook.com/111_1")
        self.assertEqual(post.posted_facebook_by_name, "Facebook, by itself")
        self.assertIsNotNone(post.posted_facebook_at)

    def test_a_post_planned_far_ahead_waits(self):
        post = self.planned(days=40)
        facebook_pages.sync(post)
        post.refresh_from_db()
        self.assertEqual((post.facebook_state, self.facebook.posts()), ("", []))

    def test_posts_without_facebook_words_or_a_time_or_approval_stay_on_the_phone(self):
        posts = [
            self.planned(facebook_text=""),
            self.approved(),
            self.post(planned_for=timezone.now() + timedelta(days=2)),
            self.planned(days=-1),  # missed: a person decides
        ]
        for post in posts:
            facebook_pages.sync(post)
        self.assertEqual(self.facebook.posts(), [])

    def test_a_broken_page_hands_over_nothing(self):
        FacebookPage.objects.update(broken_at=timezone.now())
        post = self.planned()
        facebook_pages.sync(post)
        self.assertEqual(self.facebook.posts(), [])
        self.as_user(self.editor)
        self.assertFalse(self.client.get(posts_url("alpha", "detail", post.pk)).data["facebook_by_itself"])

    def test_another_branchs_posts_dont_go_to_this_page(self):
        post = self.planned(branch=self.beta)
        facebook_pages.sync(post)
        self.assertEqual(self.facebook.posts(), [])

    def test_a_post_with_a_picture_goes_as_a_photo(self):
        post = self.post(status="waiting", planned_for=timezone.now() + timedelta(days=2), planned_by=self.editor)
        self.as_user(self.editor)
        self.assertEqual(self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()},
                                          format="multipart").status_code, 200)
        self.as_user(self.minister)
        self.act("approve", post.pk)
        [request] = self.facebook.posts()
        self.assertEqual(request.url.path, f"/{VERSION}/111/photos")
        self.assertIn(b'name="source"', request.content)
        self.assertIn(b"Content-Type: image/webp\r\n\r\nRIFF", request.content)  # the stored picture itself
        post.refresh_from_db()
        self.assertEqual((post.facebook_object_id, post.facebook_post_id), ("111_1", "111_1"))

    def test_the_token_is_never_in_the_post_or_its_answer(self):
        post = self.scheduled()
        self.as_user(self.editor)
        answer = json.dumps(self.client.get(posts_url("alpha", "detail", post.pk)).data, default=str)
        self.assertNotIn("page-token-1", answer)
        self.assertNotIn("facebook_object_id", answer)


class ChangesTests(FacebookTestCase):
    def setUp(self):
        super().setUp()
        self.page = self.connected_page()

    def test_a_writers_change_takes_it_back_and_it_waits_for_the_minister(self):
        post = self.scheduled()
        self.as_user(self.editor)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"facebook_text": "Come early"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual((response.data["status"], response.data["facebook_state"]), ("waiting", ""))
        self.assertEqual(self.facebook.deletes()[0].url.path, f"/{VERSION}/111_1")
        self.assertEqual(self.facebook.posts(), [])

    def test_the_ministers_change_goes_to_facebook_again_with_the_new_words(self):
        post = self.scheduled()
        self.as_user(self.minister)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"facebook_text": "Come early"}, format="json")
        self.assertEqual(response.data["facebook_state"], "scheduled")
        self.assertEqual(len(self.facebook.deletes()), 1)
        self.assertEqual(self.facebook.form(self.facebook.posts()[0])["message"][0], "Come early\n\nhttps://upcz.example/alpha")

    def test_a_new_time_reschedules_it(self):
        post = self.scheduled()
        later = timezone.now() + timedelta(days=5)
        self.as_user(self.editor)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"planned_for": later.isoformat()}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["facebook_state"], "scheduled")
        self.assertEqual(self.facebook.form(self.facebook.posts()[0])["scheduled_publish_time"], [str(int(later.timestamp()))])

    def test_no_time_takes_it_back(self):
        post = self.scheduled()
        self.as_user(self.editor)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"planned_for": None}, format="json")
        self.assertEqual(response.data["facebook_state"], "")
        self.assertEqual(len(self.facebook.deletes()), 1)

    def test_sending_back_takes_it_back(self):
        post = self.scheduled()
        self.as_user(self.minister)
        response = self.act("send-back", post.pk, {"note": "Please add the time."})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["facebook_state"], "")
        self.assertEqual(len(self.facebook.deletes()), 1)

    def test_deleting_takes_it_back(self):
        post = self.scheduled()
        self.as_user(self.editor)
        self.assertEqual(self.client.delete(posts_url("alpha", "detail", post.pk)).status_code, 204)
        self.assertEqual(len(self.facebook.deletes()), 1)

    def test_a_new_picture_takes_it_back(self):
        post = self.scheduled()
        self.as_user(self.editor)
        response = self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(self.facebook.deletes()), 1)
        self.assertEqual(response.data["status"], "waiting")

    def test_a_change_to_the_whatsapp_words_leaves_facebook_alone(self):
        post = self.scheduled()
        self.as_user(self.minister)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"whatsapp_text": "Come on time"}, format="json")
        self.assertEqual(response.data["facebook_state"], "scheduled")
        self.assertEqual((self.facebook.deletes(), self.facebook.posts()), ([], []))

    def test_a_writers_whatsapp_change_still_takes_it_back_as_it_needs_approving_again(self):
        post = self.scheduled()
        self.as_user(self.editor)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"whatsapp_text": "Come on time"}, format="json")
        self.assertEqual((response.data["status"], response.data["facebook_state"]), ("waiting", ""))
        self.assertEqual(len(self.facebook.deletes()), 1)

    def test_when_facebook_doesnt_answer_the_change_is_refused(self):
        post = self.scheduled()
        self.facebook.down = True
        self.as_user(self.editor)
        for response in (
            self.client.patch(posts_url("alpha", "detail", post.pk), {"facebook_text": "Old words gone"}, format="json"),
            self.client.delete(posts_url("alpha", "detail", post.pk)),
        ):
            self.assertEqual(response.status_code, 503)
            self.assertIn("couldn't be taken back", str(response.data["detail"]))
        self.as_user(self.minister)
        self.assertEqual(self.act("send-back", post.pk, {"note": "Change it."}).status_code, 503)
        post.refresh_from_db()
        self.assertEqual((post.facebook_text, post.status, post.facebook_state), ("Come", "approved", "scheduled"))

    def test_a_post_removed_on_facebook_itself_counts_as_taken_back(self):
        post = self.scheduled()
        self.facebook.delete_answer = graph_error(400, 100, 33)
        self.as_user(self.editor)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"facebook_text": "New"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)

    def test_facebook_posting_isnt_marked_by_hand_while_facebook_has_it(self):
        post = self.scheduled()
        self.as_user(self.editor)
        response = self.act("posted", post.pk, {"platform": "facebook"})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["detail"], "Facebook posts this by itself, so it isn't marked by hand.")
        # WhatsApp is still marked by hand.
        self.assertEqual(self.act("posted", post.pk, {"platform": "whatsapp"}).status_code, 200)

    def test_a_post_marked_by_hand_is_not_handed_over(self):
        post = self.planned(posted_facebook_at=timezone.now(), posted_facebook_by_name="Peter Mwale")
        facebook_pages.sync(post)
        self.assertEqual(self.facebook.posts(), [])


class ProblemTests(FacebookTestCase):
    def setUp(self):
        super().setUp()
        self.page = self.connected_page()

    def test_a_refused_post_goes_back_to_the_phone_and_the_planner_is_told(self):
        self.facebook.post_answer = graph_error(400, 100)
        post = self.planned()
        facebook_pages.sync(post)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "failed")
        self.assertEqual(post.facebook_problem, facebook_pages.REFUSED)
        self.assertEqual(self.notes(self.editor), [f"Choir practice: {facebook_pages.REFUSED}"])
        # Who connected the page (the minister here) is told too, as the bell is theirs.
        self.assertEqual(self.notes(self.minister), [f"Choir practice: {facebook_pages.REFUSED}"])
        self.assertEqual(Notification.objects.filter(person=self.editor).get().link, f"/dashboard/social/alpha/{post.pk}")
        # And the Social posts summary counts it for everyone who looks after the posts.
        self.assertEqual(self.client.get(posts_url("alpha", "summary")).data["facebook_problems"], 1)
        # It isn't tried again as it is, but a change hands it over again.
        self.facebook.post_answer = None
        facebook_pages.sync(post)
        self.assertEqual(len(self.facebook.posts()), 1)
        self.as_user(self.minister)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"facebook_text": "Fixed"}, format="json")
        self.assertEqual((response.data["facebook_state"], response.data["facebook_problem"]), ("scheduled", ""))

    def test_a_refused_post_can_be_marked_by_hand(self):
        self.facebook.post_answer = graph_error(400, 100)
        post = self.planned()
        facebook_pages.sync(post)
        self.as_user(self.editor)
        self.assertEqual(self.act("posted", post.pk, {"platform": "facebook"}).status_code, 200)

    def test_a_lost_permission_marks_the_page_broken_and_tells_who_connected_it(self):
        self.facebook.post_answer = graph_error(400, 190)
        post = self.planned()
        facebook_pages.sync(post)
        post.refresh_from_db()
        self.page.refresh_from_db()
        self.assertIsNotNone(self.page.broken_at)
        self.assertEqual((post.facebook_state, post.facebook_problem), ("", facebook_pages.PAGE_BROKEN))
        self.assertTrue(any("Please connect it again." in note for note in self.notes(self.minister)))
        self.assertEqual(self.notes(self.editor), [f"Choir practice: {facebook_pages.PAGE_BROKEN}"])
        self.as_user(self.minister)
        self.assertTrue(self.client.get(status_url()).data["needs_connecting_again"])

    def test_facebook_busy_leaves_it_for_the_regular_check(self):
        self.facebook.post_answer = graph_error(500, 2)
        post = self.planned()
        facebook_pages.sync(post)
        post.refresh_from_db()
        self.assertEqual((post.facebook_state, post.facebook_problem), ("", facebook_pages.DIDNT_ANSWER))
        self.assertEqual(Notification.objects.count(), 0)
        self.facebook.post_answer = None
        self.assertEqual(facebook_pages.check()["handed_over"], 1)
        post.refresh_from_db()
        self.assertEqual((post.facebook_state, post.facebook_problem), ("scheduled", ""))

    def test_no_answer_at_all_is_kept_as_words_not_an_error(self):
        self.facebook.down = True
        post = self.planned()
        self.as_user(self.minister)
        post.status = "waiting"
        post.save()
        response = self.act("approve", post.pk)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["facebook_problem"], facebook_pages.DIDNT_ANSWER)

    def test_an_unreadable_saved_token_means_connecting_again(self):
        FacebookPage.objects.update(page_token="not-a-sealed-token")
        post = self.planned()
        facebook_pages.sync(post)
        self.page.refresh_from_db()
        self.assertIsNotNone(self.page.broken_at)


class CheckTests(FacebookTestCase):
    def setUp(self):
        super().setUp()
        self.page = self.connected_page()

    def due(self, minutes_ago):
        post = self.scheduled()
        SocialPost.objects.filter(pk=post.pk).update(planned_for=timezone.now() - timedelta(minutes=minutes_ago))
        post.refresh_from_db()
        return post

    def test_posts_facebook_published_are_marked_with_their_link(self):
        post = self.due(5)
        self.facebook.published[post.facebook_post_id] = True
        self.assertEqual(facebook_pages.check()["published"], 1)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "published")
        self.assertEqual(post.facebook_url, f"https://www.facebook.com/{post.facebook_post_id}")
        self.assertEqual(post.posted_facebook_at, post.planned_for)
        self.assertEqual(post.posted_facebook_by_name, "Facebook, by itself")
        self.as_user(self.editor)
        self.assertEqual(self.client.get(posts_url("alpha", "detail", post.pk)).data["stage"], "posted")

    def test_a_post_not_yet_published_is_left_a_while(self):
        post = self.due(30)
        self.assertEqual(facebook_pages.check()["given_back"], 0)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "scheduled")

    def test_a_post_not_published_hours_later_goes_back_to_the_phone(self):
        post = self.due(3 * 60)
        self.assertEqual(facebook_pages.check()["given_back"], 1)
        post.refresh_from_db()
        self.assertEqual((post.facebook_state, post.facebook_problem), ("failed", facebook_pages.NOT_POSTED))
        self.assertEqual(self.notes(self.editor), [f"Choir practice: {facebook_pages.NOT_POSTED}"])

    def test_posts_planned_too_far_ahead_are_handed_over_when_they_come_near(self):
        post = self.planned(days=40)
        self.assertEqual(facebook_pages.check()["handed_over"], 0)
        SocialPost.objects.filter(pk=post.pk).update(planned_for=timezone.now() + timedelta(days=20))
        self.assertEqual(facebook_pages.check()["handed_over"], 1)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "scheduled")

    def test_the_regular_scheduled_call_runs_the_check(self):
        post = self.due(5)
        self.facebook.published[post.facebook_post_id] = True
        with override_settings(SYNC_TOKEN="sync-token"), \
                mock.patch("church_erp.api.views.sync_youtube_sermons", return_value={"synced": 0}):
            response = self.client.post(reverse("sync-youtube"), HTTP_X_SYNC_TOKEN="sync-token")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["facebook"], {"published": 1, "given_back": 0, "handed_over": 0})

    def test_a_failed_facebook_check_doesnt_stop_the_youtube_sync(self):
        with override_settings(SYNC_TOKEN="sync-token"), \
                mock.patch("church_erp.api.views.sync_youtube_sermons", return_value={"synced": 0}), \
                mock.patch("church_erp.api.views.check_facebook_posts", side_effect=RuntimeError("boom")), \
                self.assertLogs("church_erp.api.views", "ERROR"):
            response = self.client.post(reverse("sync-youtube"), HTTP_X_SYNC_TOKEN="sync-token")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["synced"], 0)
        self.assertIn("error", response.json()["facebook"])

    def test_facebook_busy_during_the_check_leaves_posts_as_they_are(self):
        post = self.due(3 * 60)
        self.facebook.read_answer = graph_error(503, 2)
        self.assertEqual(facebook_pages.check()["given_back"], 0)
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "scheduled")


class MetaCallbackTests(FacebookTestCase):
    def test_removing_upcz_from_facebook_forgets_the_persons_pages(self):
        self.connected_page()
        other = self.connected_page(branch=self.beta, page=OTHER_PAGE)
        FacebookPage.objects.filter(pk=other.pk).update(facebook_user="fb-person-2")
        post = self.scheduled()
        response = self.client.post(reverse("facebook-deauthorize"),
                                    {"signed_request": signed({"algorithm": "HMAC-SHA256", "user_id": "fb-person-1"})})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(list(FacebookPage.objects.values_list("page_id", flat=True)), ["222"])
        post.refresh_from_db()
        self.assertEqual(post.facebook_state, "")

    def test_a_request_not_signed_with_the_app_secret_is_refused(self):
        self.connected_page()
        for value in (signed({"algorithm": "HMAC-SHA256", "user_id": "fb-person-1"}, secret="wrong"), "nonsense", ""):
            response = self.client.post(reverse("facebook-deauthorize"), {"signed_request": value})
            self.assertEqual(response.status_code, 400)
            response = self.client.post(reverse("facebook-data-deletion"), {"signed_request": value})
            self.assertEqual(response.status_code, 400)
        self.assertTrue(FacebookPage.objects.exists())

    def test_a_deletion_request_answers_with_a_code_to_look_up(self):
        self.connected_page()
        response = self.client.post(reverse("facebook-data-deletion"),
                                    {"signed_request": signed({"algorithm": "HMAC-SHA256", "user_id": "fb-person-1"})})
        self.assertEqual(response.status_code, 200)
        body = response.json()
        code = body["confirmation_code"]
        self.assertEqual(body["url"], f"https://upcz.example/facebook-data-deletion?code={code}")
        self.assertFalse(FacebookPage.objects.exists())
        deletion = FacebookDeletion.objects.get()
        self.assertEqual(deletion.pages_removed, 1)
        self.assertNotIn("fb-person-1", deletion.facebook_user_hash)

        looked_up = self.client.get(reverse("facebook-data-deletion-status", args=[code]))
        self.assertEqual(looked_up.status_code, 200)
        self.assertEqual((looked_up.json()["pages_removed"], looked_up.json()["done"]), (1, True))
        self.assertEqual(self.client.get(reverse("facebook-data-deletion-status", args=["unknown"])).status_code, 404)

    def test_unfinished_sign_ins_are_forgotten_too(self):
        self.facebook.pages = [PAGE, OTHER_PAGE]
        _, query = self.begin()
        self.come_back(query["state"])
        self.assertEqual(FacebookConnectAttempt.objects.get().facebook_user, "fb-person-1")
        facebook_pages.forget_person("fb-person-1")
        self.assertFalse(FacebookConnectAttempt.objects.exists())
