"""Connecting a branch's YouTube channel by signing in with Google (T30)."""
import base64
import hashlib
from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import httpx
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from church_erp.core.models import StaffChange
from church_erp.content import youtube_connect
from church_erp.content.models import YouTubeConnectAttempt, YouTubeConnection

from .test_staff_content import StaffContentTestCase, staff

CHANNEL = "UC" + "a" * 22
OTHER_CHANNEL = "UC" + "b" * 22
RETURN = "https://site.example/dashboard/youtube/connected"


class FakeGoogle:
    """Google's token, channel and revoke addresses, as far as connecting uses them."""

    def __init__(self, channels=None, scope=youtube_connect.SCOPE, refresh="refresh-1", token_status=200,
                 refresh_error=None, down=False):
        self.channels = [{"id": CHANNEL, "snippet": {"title": "UPCZ Alpha"}}] if channels is None else channels
        self.scope = scope
        self.refresh = refresh
        self.token_status = token_status
        self.refresh_error = refresh_error
        self.down = down
        self.requests = []
        self.revoked = []

    def handler(self, request):
        self.requests.append(request)
        if self.down:
            raise httpx.ConnectTimeout("no answer", request=request)
        url = str(request.url)
        if url == youtube_connect.TOKEN_URL:
            form = parse_qs(request.content.decode())
            if form["grant_type"] == ["refresh_token"]:
                if self.refresh_error:
                    return httpx.Response(400, json={"error": self.refresh_error})
                return httpx.Response(200, json={"access_token": "short-lived", "expires_in": 3599})
            if self.token_status != 200:
                return httpx.Response(self.token_status, json={"error": "invalid_grant"})
            body = {"access_token": "access-1", "expires_in": 3599, "scope": self.scope, "token_type": "Bearer"}
            if self.refresh:
                body["refresh_token"] = self.refresh
            return httpx.Response(200, json=body)
        if url == youtube_connect.REVOKE_URL:
            self.revoked.append(parse_qs(request.content.decode())["token"][0])
            return httpx.Response(200)
        if request.url.path.endswith("/channels"):
            assert request.headers["Authorization"] == "Bearer access-1"
            return httpx.Response(200, json={"items": self.channels})
        return httpx.Response(404)

    def client(self):
        return httpx.Client(transport=httpx.MockTransport(self.handler))

    def form(self, index=0):
        return parse_qs(self.requests[index].content.decode())


def status_url(scope="alpha"):
    return reverse("staff-branch-youtube", args=[scope])


def connect_url(scope="alpha"):
    return reverse("staff-branch-youtube-connect", args=[scope])


def disconnect_url(scope="alpha"):
    return reverse("staff-branch-youtube-disconnect", args=[scope])


CONNECTED = reverse("staff-youtube-connected")


@override_settings(GOOGLE_OAUTH_CLIENT_ID="client-1.apps.googleusercontent.com", GOOGLE_OAUTH_CLIENT_SECRET="s3cret",
                   YOUTUBE_CONNECT_RETURN_URL=RETURN)
class ConnectTestCase(StaffContentTestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.minister = staff("minister", cls.alpha, role="branch_admin")
        cls.beta_minister = staff("beta-minister", cls.beta, role="branch_admin")
        cls.national = staff("national", None, role="super_admin", is_superuser=True)

    def setUp(self):
        self.client.force_authenticate(self.minister)

    def begin(self, scope="alpha"):
        response = self.client.post(connect_url(scope))
        self.assertEqual(response.status_code, 200, response.data)
        query = parse_qs(urlsplit(response.data["url"]).query)
        return response.data["url"], {key: values[0] for key, values in query.items()}

    def come_back(self, google, state, code="code-1", **extra):
        with mock.patch("church_erp.content.youtube_connect.httpx.Client", return_value=google.client()):
            return self.client.post(CONNECTED, {"state": state, "code": code, **extra}, format="json")


class StartTests(ConnectTestCase):
    def test_the_minister_gets_googles_sign_in_page_with_a_one_time_state(self):
        url, query = self.begin()
        self.assertTrue(url.startswith(youtube_connect.AUTH_URL + "?"))
        self.assertEqual(query["client_id"], "client-1.apps.googleusercontent.com")
        self.assertEqual(query["redirect_uri"], RETURN)
        self.assertEqual(query["scope"], "https://www.googleapis.com/auth/youtube")
        self.assertEqual(query["access_type"], "offline")
        self.assertEqual(query["prompt"], "consent select_account")
        self.assertEqual(query["code_challenge_method"], "S256")
        attempt = YouTubeConnectAttempt.objects.get()
        self.assertEqual((attempt.branch, attempt.user), (self.alpha, self.minister))
        # Only a hash of the state is kept, and the challenge matches the kept verifier.
        self.assertEqual(attempt.state_hash, hashlib.sha256(query["state"].encode()).hexdigest())
        challenge = base64.urlsafe_b64encode(hashlib.sha256(attempt.code_verifier.encode()).digest()).decode().rstrip("=")
        self.assertEqual(query["code_challenge"], challenge)
        self.assertNotIn("s3cret", url)

    def test_each_start_has_its_own_state(self):
        _, first = self.begin()
        _, second = self.begin()
        self.assertNotEqual(first["state"], second["state"])

    def test_national_admins_can_connect_any_branch(self):
        self.client.force_authenticate(self.national)
        self.begin("beta")

    def test_content_editors_see_the_card_but_cannot_connect(self):
        self.client.force_authenticate(self.editor)
        response = self.client.get(status_url())
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["can_connect"])
        for url in (connect_url(), disconnect_url()):
            self.assertEqual(self.client.post(url).status_code, 403)
        self.assertFalse(YouTubeConnectAttempt.objects.exists())

    def test_another_branchs_minister_is_refused(self):
        self.client.force_authenticate(self.beta_minister)
        self.assertEqual(self.client.get(status_url()).status_code, 403)
        self.assertEqual(self.client.post(connect_url()).status_code, 403)

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="", GOOGLE_OAUTH_CLIENT_SECRET="")
    def test_says_so_until_the_google_project_is_set_up(self):
        response = self.client.post(connect_url())
        self.assertEqual(response.status_code, 503)
        self.assertIn("isn't set up yet", response.data["detail"])
        self.assertEqual(response.data["code"], "not_set_up")
        self.assertFalse(self.client.get(status_url()).data["set_up"])

    def test_old_attempts_are_cleared(self):
        old = YouTubeConnectAttempt.objects.create(
            state_hash="x" * 64, code_verifier="v", branch=self.alpha, user=self.minister,
            expires_at=timezone.now() - timedelta(days=2),
        )
        self.begin()
        self.assertFalse(YouTubeConnectAttempt.objects.filter(pk=old.pk).exists())


class FinishTests(ConnectTestCase):
    def test_connects_the_channel_and_records_it_for_the_sync(self):
        _, query = self.begin()
        google = FakeGoogle()
        response = self.come_back(google, query["state"])
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data, {"branch": "alpha", "branch_name": self.alpha.name,
                                         "channel_title": "UPCZ Alpha", "channel_id": CHANNEL})
        # The code goes back to Google with the verifier, the secret and the same return address.
        form = google.form(0)
        self.assertEqual(form["grant_type"], ["authorization_code"])
        self.assertEqual(form["code"], ["code-1"])
        self.assertEqual(form["redirect_uri"], [RETURN])
        self.assertEqual(form["client_secret"], ["s3cret"])
        self.assertEqual(form["code_verifier"], [YouTubeConnectAttempt.objects.get().code_verifier])

        connection = YouTubeConnection.objects.get()
        self.assertEqual((connection.branch, connection.channel_id, connection.channel_title),
                         (self.alpha, CHANNEL, "UPCZ Alpha"))
        self.assertEqual(connection.connected_by, self.minister)
        # Kept encrypted, and readable again by the server.
        self.assertNotIn("refresh-1", connection.refresh_token)
        self.assertEqual(youtube_connect.unseal(connection.refresh_token), "refresh-1")
        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.youtube_channel_id, CHANNEL)
        change = StaffChange.objects.get(section="youtube")
        self.assertEqual((change.action, change.target, change.branch), ("connected", "UPCZ Alpha", self.alpha))

        status = self.client.get(status_url()).data
        self.assertTrue(status["connected"])
        self.assertEqual(status["channel_title"], "UPCZ Alpha")
        self.assertEqual(status["connected_by"], "minister")
        self.assertNotIn("refresh_token", status)
        self.assertNotIn("refresh-1", str(status))

    def test_a_state_works_once(self):
        _, query = self.begin()
        self.assertEqual(self.come_back(FakeGoogle(), query["state"]).status_code, 200)
        again = self.come_back(FakeGoogle(), query["state"])
        self.assertEqual(again.status_code, 400)
        self.assertIn("expired or was already used", again.data["detail"])
        self.assertEqual(again.data["code"], "expired")

    def test_unknown_and_expired_states_are_refused(self):
        response = self.come_back(FakeGoogle(), "made-up")
        self.assertEqual(response.status_code, 400)
        self.assertNotIn("branch", response.data)
        _, query = self.begin()
        YouTubeConnectAttempt.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.come_back(FakeGoogle(), query["state"]).status_code, 400)
        self.assertFalse(YouTubeConnection.objects.exists())

    def test_someone_else_cannot_finish_your_sign_in(self):
        _, query = self.begin()
        self.client.force_authenticate(self.national)
        google = FakeGoogle()
        response = self.come_back(google, query["state"])
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["code"], "not_yours")
        self.assertEqual(google.requests, [])
        # The minister can still finish it.
        self.client.force_authenticate(self.minister)
        self.assertEqual(self.come_back(FakeGoogle(), query["state"]).status_code, 200)

    def test_signed_out_people_are_refused(self):
        _, query = self.begin()
        self.client.force_authenticate(None)
        self.assertEqual(self.come_back(FakeGoogle(), query["state"]).status_code, 401)

    def test_declining_on_googles_page_connects_nothing_and_says_where_to_go(self):
        _, query = self.begin()
        google = FakeGoogle()
        response = self.come_back(google, query["state"], code="", error="access_denied")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["branch"], "alpha")
        self.assertIn("permission wasn't given", response.data["detail"])
        self.assertEqual(response.data["code"], "declined")
        self.assertEqual(google.requests, [])

    def test_without_the_youtube_permission_nothing_is_kept(self):
        _, query = self.begin()
        google = FakeGoogle(scope="openid")
        response = self.come_back(google, query["state"])
        self.assertEqual(response.status_code, 400)
        self.assertIn("tick the YouTube permission", response.data["detail"])
        self.assertEqual(response.data["code"], "no_youtube_permission")
        self.assertEqual(google.revoked, ["refresh-1"])
        self.assertFalse(YouTubeConnection.objects.exists())

    def test_without_a_lasting_permission_nothing_is_kept(self):
        _, query = self.begin()
        response = self.come_back(FakeGoogle(refresh=None), query["state"])
        self.assertEqual(response.status_code, 400)
        self.assertIn("lasting permission", response.data["detail"])
        self.assertEqual(response.data["code"], "no_lasting_permission")
        self.assertFalse(YouTubeConnection.objects.exists())

    def test_an_account_without_a_channel_is_refused(self):
        _, query = self.begin()
        google = FakeGoogle(channels=[])
        response = self.come_back(google, query["state"])
        self.assertEqual(response.status_code, 400)
        self.assertIn("no YouTube channel", response.data["detail"])
        self.assertEqual(response.data["code"], "no_channel")
        self.assertEqual(google.revoked, ["refresh-1"])

    def test_a_channel_already_connected_to_another_branch_is_refused(self):
        YouTubeConnection.objects.create(branch=self.beta, channel_id=CHANNEL, channel_title="UPCZ Alpha",
                                         refresh_token=youtube_connect.seal("beta"), connected_at=timezone.now())
        _, query = self.begin()
        google = FakeGoogle()
        response = self.come_back(google, query["state"])
        self.assertEqual(response.status_code, 409)
        self.assertIn("already connected to", response.data["detail"])
        self.assertEqual((response.data["code"], response.data["branch"]), ("taken", "alpha"))
        self.assertEqual(google.revoked, ["refresh-1"])
        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.youtube_channel_id, "")

    def test_a_bad_code_or_google_being_down_connects_nothing(self):
        for google, status in ((FakeGoogle(token_status=400), 400), (FakeGoogle(token_status=503), 502),
                               (FakeGoogle(down=True), 502)):
            with self.subTest(status=status):
                _, query = self.begin()
                self.assertEqual(self.come_back(google, query["state"]).status_code, status)
        self.assertFalse(YouTubeConnection.objects.exists())

    def test_nothing_from_google_is_logged(self):
        _, query = self.begin()
        with self.assertLogs("church_erp.content.youtube_connect", level="WARNING") as logs:
            self.come_back(FakeGoogle(token_status=400), query["state"], code="secret-code")
        self.assertNotIn("secret-code", "\n".join(logs.output))
        self.assertNotIn("s3cret", "\n".join(logs.output))

    def test_connecting_again_replaces_the_permission_and_releases_the_old_one(self):
        _, query = self.begin()
        self.come_back(FakeGoogle(), query["state"])
        YouTubeConnection.objects.update(broken_at=timezone.now())
        _, query = self.begin()
        google = FakeGoogle(refresh="refresh-2", channels=[{"id": OTHER_CHANNEL, "snippet": {"title": "UPCZ Alpha Live"}}])
        self.assertEqual(self.come_back(google, query["state"]).status_code, 200)
        connection = YouTubeConnection.objects.get()
        self.assertEqual(connection.channel_id, OTHER_CHANNEL)
        self.assertIsNone(connection.broken_at)
        self.assertEqual(youtube_connect.unseal(connection.refresh_token), "refresh-2")
        self.assertEqual(google.revoked, ["refresh-1"])
        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.youtube_channel_id, OTHER_CHANNEL)


class DisconnectTests(ConnectTestCase):
    def setUp(self):
        super().setUp()
        _, query = self.begin()
        self.come_back(FakeGoogle(), query["state"])

    def test_disconnecting_tells_google_and_keeps_the_channel_for_the_sync(self):
        google = FakeGoogle()
        with mock.patch("church_erp.content.youtube_connect.httpx.Client", return_value=google.client()):
            response = self.client.post(disconnect_url())
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["connected"])
        self.assertEqual(response.data["youtube_channel_id"], CHANNEL)
        self.assertEqual(google.revoked, ["refresh-1"])
        self.assertFalse(YouTubeConnection.objects.exists())
        self.assertTrue(StaffChange.objects.filter(section="youtube", action="disconnected").exists())


class AccessTokenTests(ConnectTestCase):
    def connect(self):
        _, query = self.begin()
        self.come_back(FakeGoogle(), query["state"])

    def test_gives_a_short_lived_token(self):
        self.connect()
        google = FakeGoogle()
        token = youtube_connect.access_token(self.alpha, client=google.client())
        self.assertEqual((token.token, token.expires_in), ("short-lived", 3599))
        self.assertEqual(google.form(0)["refresh_token"], ["refresh-1"])

    def test_a_removed_permission_marks_the_connection_for_connecting_again(self):
        self.connect()
        with self.assertRaises(youtube_connect.NotConnected):
            youtube_connect.access_token(self.alpha, client=FakeGoogle(refresh_error="invalid_grant").client())
        self.assertIsNotNone(YouTubeConnection.objects.get().broken_at)
        self.assertTrue(self.client.get(status_url()).data["needs_connecting_again"])
        with self.assertRaises(youtube_connect.NotConnected):
            youtube_connect.access_token(self.alpha, client=FakeGoogle().client())

    def test_an_unconnected_branch_has_no_token(self):
        with self.assertRaises(youtube_connect.NotConnected):
            youtube_connect.access_token(self.beta, client=FakeGoogle().client())

    def test_a_changed_secret_key_means_connecting_again(self):
        self.connect()
        with override_settings(SECRET_KEY="another-secret-key-for-this-test"):
            with self.assertRaises(youtube_connect.NotConnected):
                youtube_connect.access_token(self.alpha, client=FakeGoogle().client())
