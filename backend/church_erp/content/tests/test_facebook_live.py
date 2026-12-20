"""Going live on a branch's Facebook Page, and streaming to YouTube and Facebook at the same time
via the church's relay server."""
import json
from unittest import mock
from urllib.parse import parse_qs

import httpx
from django.test import override_settings
from django.utils import timezone

from church_erp.content import facebook_pages, youtube_connect
from church_erp.content.models import FacebookPage, LiveBroadcast, SocialPost, YouTubeConnection
from church_erp.core.models import StaffChange

from .test_staff_content import StaffContentTestCase, staff
from .test_youtube_live import INGEST_URL as YT_INGEST_URL, FakeYouTube, live_url

FB_INGEST_URL = "rtmps://live-api-s.facebook.com:443/rtmp/FB-secret-key-999"
RELAY_INGEST_URL = "rtmps://relay.upcz.example/live/rel-key-abc123"
RELAY_URL = "https://relay.upcz.example"
RELAY_TOKEN = "relay-secret-token"


class FakeMetaAndRelay:
    """Fake Meta Graph Live Video API + Relay HTTP control API."""

    def __init__(
        self,
        fb_status="LIVE",
        fb_fail=None,
        fb_down=False,
        fb_end_fail=None,
        relay_down=False,
        relay_status=201,
    ):
        self.fb_status = fb_status
        self.fb_fail = fb_fail  # (status, code, message) for POST /{page_id}/live_videos
        self.fb_down = fb_down
        self.fb_end_fail = fb_end_fail  # (status, code, message) for POST /{video_id}
        self.relay_down = relay_down
        self.relay_status = relay_status
        self.calls = []
        self.fb_bodies = []
        self.relay_sessions = {}
        self.relay_deleted = []
        self.fb_ended = []

    def handler(self, request):
        url = str(request.url)
        if url.startswith(RELAY_URL):
            if self.relay_down:
                raise httpx.ConnectTimeout("relay down", request=request)
            assert request.headers.get("Authorization") == f"Bearer {RELAY_TOKEN}"
            path = request.url.path
            self.calls.append(f"RELAY {request.method} {path}")
            if request.method == "POST" and path == "/sessions":
                body = json.loads(request.content.decode())
                if self.relay_status >= 400:
                    return httpx.Response(self.relay_status, json={"error": "relay_error"})
                self.relay_sessions[body["session_id"]] = body["targets"]
                return httpx.Response(
                    self.relay_status,
                    json={"session_id": body["session_id"], "ingest_url": RELAY_INGEST_URL},
                )
            if request.method == "DELETE" and path.startswith("/sessions/"):
                sid = path.split("/sessions/", 1)[1]
                self.relay_deleted.append(sid)
                self.relay_sessions.pop(sid, None)
                return httpx.Response(204)
            return httpx.Response(404)

        if url.startswith(facebook_pages.GRAPH):
            if self.fb_down:
                raise httpx.ConnectTimeout("fb down", request=request)
            path = request.url.path.split("/", 2)[-1]  # strip /v21.0/
            self.calls.append(f"FB {request.method} {path}")
            body = parse_qs(request.content.decode()) if request.content else {}
            if request.method == "POST" and path.endswith("/live_videos"):
                self.fb_bodies.append(body)
                if self.fb_fail:
                    status, code, message = self.fb_fail
                    return httpx.Response(status, json={"error": {"code": code, "message": message}})
                return httpx.Response(
                    200,
                    json={
                        "id": "fbvid-1",
                        "secure_stream_url": FB_INGEST_URL,
                        "permalink_url": "/upczalpha/videos/fbvid-1/",
                        "status": "LIVE_NOW",
                    },
                )
            if request.method == "GET" and path == "fbvid-1":
                if self.fb_fail:
                    status, code, message = self.fb_fail
                    return httpx.Response(status, json={"error": {"code": code, "message": message}})
                return httpx.Response(
                    200,
                    json={
                        "id": "fbvid-1",
                        "status": self.fb_status,
                        "secure_stream_url": FB_INGEST_URL,
                        "permalink_url": "/upczalpha/videos/fbvid-1/",
                    },
                )
            if request.method == "POST" and path == "fbvid-1":
                if self.fb_end_fail:
                    status, code, message = self.fb_end_fail
                    return httpx.Response(status, json={"error": {"code": code, "message": message}})
                if body.get("end_live_video") == ["true"]:
                    self.fb_ended.append(path)
                return httpx.Response(200, json={"id": "fbvid-1"})
            return httpx.Response(404)

        raise AssertionError(f"Unexpected URL: {url}")

    def patch(self, yt_fake=None):
        real_client = httpx.Client

        def route(request):
            url = str(request.url)
            if url.startswith(RELAY_URL) or url.startswith(facebook_pages.GRAPH):
                return self.handler(request)
            if yt_fake is not None:
                return yt_fake.handler(request)
            raise AssertionError(f"Unexpected URL: {url}")

        return mock.patch(
            "httpx.Client",
            side_effect=lambda *a, **kw: real_client(transport=httpx.MockTransport(route)),
        )


@override_settings(
    GOOGLE_OAUTH_CLIENT_ID="client-id",
    GOOGLE_OAUTH_CLIENT_SECRET="client-secret",
    FACEBOOK_APP_ID="fb-app-1",
    FACEBOOK_APP_SECRET="fb-secret-1",
    LIVE_RELAY_URL=RELAY_URL,
    LIVE_RELAY_TOKEN=RELAY_TOKEN,
)
class FacebookAndRelayLiveTests(StaffContentTestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.minister = staff("minister", cls.alpha, role="branch_admin", first_name="Grace", last_name="Banda")
        cls.media = staff("media", cls.alpha, may_go_live=True, first_name="Peter", last_name="Phiri")
        YouTubeConnection.objects.create(
            branch=cls.alpha,
            channel_id="UC" + "a" * 22,
            channel_title="UPCZ Alpha",
            refresh_token=youtube_connect.seal("refresh-1"),
            connected_at=timezone.now(),
        )
        FacebookPage.objects.create(
            branch=cls.alpha,
            page_id="100200300",
            page_name="UPCZ Alpha Page",
            page_token=facebook_pages.seal("page-token-1"),
            connected_at=timezone.now(),
        )

    def start(self, user, body, yt_fake=None, fb_fake=None):
        self.client.force_authenticate(user)
        yt_fake = yt_fake or FakeYouTube()
        fb_fake = fb_fake or FakeMetaAndRelay()
        with fb_fake.patch(yt_fake):
            return self.client.post(live_url("staff-branch-live-start"), body, format="json")

    def test_status_reports_youtube_facebook_and_relay(self):
        self.client.force_authenticate(self.media)
        data = self.client.get(live_url()).data
        self.assertTrue(data["connected"])
        self.assertEqual(data["facebook"], {
            "set_up": True,
            "connected": True,
            "needs_connecting_again": False,
            "page_name": "UPCZ Alpha Page",
        })
        self.assertEqual(data["relay"], {"set_up": True})

    def test_invalid_destination_is_rejected_before_calling_apis(self):
        yt = FakeYouTube()
        fb = FakeMetaAndRelay()
        res = self.start(self.media, {"title": "Sunday service", "destination": "tiktok"}, yt, fb)
        self.assertEqual(res.status_code, 400)
        self.assertIn("destination", res.data)
        self.assertEqual(yt.calls, [])
        self.assertEqual(fb.calls, [])

    def test_start_facebook_only_creates_page_live_video_and_never_stores_key(self):
        yt = FakeYouTube()
        fb = FakeMetaAndRelay()
        res = self.start(self.media, {"title": "Sunday service", "privacy": "public", "destination": "facebook"}, yt, fb)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(yt.calls, [])
        self.assertEqual(fb.calls, ["FB POST 100200300/live_videos"])
        self.assertEqual(fb.fb_bodies[0]["status"], ["LIVE_NOW"])
        self.assertEqual(res.data["destination"], "facebook")
        self.assertEqual(res.data["ingest_url"], FB_INGEST_URL)
        self.assertEqual(res["Cache-Control"], "no-store")
        self.assertEqual(res.data["watch_url"], "https://www.facebook.com/upczalpha/videos/fbvid-1/")
        self.assertEqual(res.data["facebook_watch_url"], "https://www.facebook.com/upczalpha/videos/fbvid-1/")

        row = LiveBroadcast.objects.get()
        self.assertIsNone(row.broadcast_id)
        self.assertEqual(row.facebook_video_id, "fbvid-1")
        self.assertEqual(row.relay_session_id, "")
        stored = json.dumps(list(LiveBroadcast.objects.values()), default=str)
        self.assertNotIn("FB-secret-key-999", stored)
        # Draft social post uses Facebook wording.
        post = SocialPost.objects.get(source_kind="live", source_id=row.pk)
        self.assertIn("on Facebook", post.whatsapp_text)

    def test_start_facebook_unlisted_uses_unpublished_status(self):
        fb = FakeMetaAndRelay()
        res = self.start(self.minister, {"title": "Test stream", "privacy": "unlisted", "destination": "facebook"}, fb_fake=fb)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(fb.fb_bodies[0]["status"], ["UNPUBLISHED"])

    def test_start_both_creates_youtube_facebook_and_relay_session(self):
        yt = FakeYouTube()
        fb = FakeMetaAndRelay()
        res = self.start(self.media, {"title": "Sunday service", "privacy": "public", "destination": "both"}, yt, fb)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(yt.calls, ["POST liveBroadcasts", "POST liveStreams", "POST liveBroadcasts/bind"])
        self.assertEqual(fb.calls, ["FB POST 100200300/live_videos", "RELAY POST /sessions"])
        self.assertEqual(res.data["destination"], "both")
        self.assertEqual(res.data["ingest_url"], RELAY_INGEST_URL)
        self.assertEqual(res["Cache-Control"], "no-store")
        self.assertEqual(res.data["watch_url"], "https://www.youtube.com/watch?v=bc1")
        self.assertEqual(res.data["facebook_watch_url"], "https://www.facebook.com/upczalpha/videos/fbvid-1/")

        row = LiveBroadcast.objects.get()
        self.assertTrue(row.relay_session_id.startswith("upcz-alpha-"))
        targets = fb.relay_sessions[row.relay_session_id]
        self.assertEqual(targets, [
            {"name": "youtube", "url": YT_INGEST_URL},
            {"name": "facebook", "url": FB_INGEST_URL},
        ])
        # Neither stream key nor relay key is stored anywhere.
        stored = json.dumps(list(LiveBroadcast.objects.values()), default=str)
        self.assertNotIn("abcd-efgh-ijkl-mnop", stored)
        self.assertNotIn("FB-secret-key-999", stored)
        self.assertNotIn("rel-key-abc123", stored)
        post = SocialPost.objects.get(source_kind="live", source_id=row.pk)
        self.assertIn("Watch on YouTube:", post.whatsapp_text)
        self.assertIn("Or on Facebook:", post.whatsapp_text)

    @override_settings(LIVE_RELAY_URL="", LIVE_RELAY_TOKEN="")
    def test_both_returns_503_when_relay_is_not_set_up(self):
        yt = FakeYouTube()
        fb = FakeMetaAndRelay()
        res = self.start(self.media, {"title": "Sunday service", "destination": "both"}, yt, fb)
        self.assertEqual((res.status_code, res.data["code"]), (503, "relay_not_set_up"))
        self.assertEqual(yt.calls, [])
        self.assertEqual(fb.calls, [])

    def test_both_cleans_up_youtube_if_facebook_fails(self):
        yt = FakeYouTube()
        fb = FakeMetaAndRelay(fb_fail=(403, 200, "No permission"))
        res = self.start(self.media, {"title": "Sunday service", "destination": "both"}, yt, fb)
        self.assertEqual((res.status_code, res.data["code"]), (409, "facebook_no_permission"))
        self.assertEqual(sorted(yt.deleted), [("liveBroadcasts", "bc1"), ("liveStreams", "st1")])
        self.assertFalse(LiveBroadcast.objects.exists())

    def test_both_cleans_up_youtube_and_facebook_if_relay_fails(self):
        yt = FakeYouTube()
        fb = FakeMetaAndRelay(relay_down=True)
        res = self.start(self.media, {"title": "Sunday service", "destination": "both"}, yt, fb)
        self.assertEqual((res.status_code, res.data["code"]), (502, "relay_down"))
        self.assertEqual(sorted(yt.deleted), [("liveBroadcasts", "bc1"), ("liveStreams", "st1")])
        self.assertEqual(fb.fb_ended, ["fbvid-1"])
        self.assertFalse(LiveBroadcast.objects.exists())

    def test_revoked_facebook_token_marks_page_broken(self):
        fb = FakeMetaAndRelay(fb_fail=(400, 190, "Invalid OAuth access token"))
        res = self.start(self.media, {"title": "Sunday service", "destination": "facebook"}, fb_fake=fb)
        self.assertEqual((res.status_code, res.data["code"]), (409, "facebook_connect_again"))
        self.assertIsNotNone(FacebookPage.objects.get(branch=self.alpha).broken_at)

    def test_facebook_down_returns_502(self):
        fb = FakeMetaAndRelay(fb_down=True)
        res = self.start(self.media, {"title": "Sunday service", "destination": "facebook"}, fb_fake=fb)
        self.assertEqual((res.status_code, res.data["code"]), (502, "facebook_down"))

    def test_resume_facebook_and_resume_both(self):
        fb_only = LiveBroadcast.objects.create(
            branch=self.alpha, destination="facebook", broadcast_id=None, stream_id="",
            facebook_video_id="fbvid-1", facebook_watch_url="https://www.facebook.com/upczalpha/videos/fbvid-1/",
            title="FB Sunday", started_by=self.media, started_by_name="Peter Phiri",
        )
        self.client.force_authenticate(self.minister)
        fb = FakeMetaAndRelay(fb_status="LIVE")
        with fb.patch():
            res = self.client.post(live_url("staff-branch-live-resume", pk=fb_only.pk))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["ingest_url"], FB_INGEST_URL)
        self.assertEqual(res["Cache-Control"], "no-store")

        fb_only.ended_at = timezone.now()
        fb_only.save()

        both = LiveBroadcast.objects.create(
            branch=self.alpha, destination="both", broadcast_id="bc1", stream_id="st1",
            facebook_video_id="fbvid-1", facebook_watch_url="https://www.facebook.com/upczalpha/videos/fbvid-1/",
            relay_session_id="upcz-alpha-123456",
            title="Both Sunday", started_by=self.media, started_by_name="Peter Phiri",
        )
        yt = FakeYouTube()
        fb2 = FakeMetaAndRelay(fb_status="LIVE")
        with fb2.patch(yt):
            res = self.client.post(live_url("staff-branch-live-resume", pk=both.pk))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["ingest_url"], RELAY_INGEST_URL)
        self.assertIn("upcz-alpha-123456", fb2.relay_sessions)

    def test_detail_polls_both_platforms_and_closes_relay_when_both_end(self):
        both = LiveBroadcast.objects.create(
            branch=self.alpha, destination="both", broadcast_id="bc1", stream_id="st1",
            facebook_video_id="fbvid-1", facebook_watch_url="https://www.facebook.com/upczalpha/videos/fbvid-1/",
            relay_session_id="upcz-alpha-999",
            title="Both Sunday", started_by=self.media, started_by_name="Peter Phiri",
        )
        self.client.force_authenticate(self.media)
        # While live on both, queue_live is called and broadcast stays open.
        with FakeMetaAndRelay(fb_status="LIVE").patch(FakeYouTube(stage="live", health="good")), \
                mock.patch("church_erp.content.youtube_live_views.queue_live") as q:
            data = self.client.get(live_url("staff-branch-live-detail", pk=both.pk)).data
            self.assertEqual(data["youtube"], {"stage": "live", "health": "good"})
            self.assertEqual(data["facebook"], {"stage": "live"})
            self.assertIsNone(data["ended_at"])
            q.assert_called_once()

        # If only YouTube ended while Facebook is still live, keep open.
        with FakeMetaAndRelay(fb_status="LIVE").patch(FakeYouTube(stage="complete")):
            data = self.client.get(live_url("staff-branch-live-detail", pk=both.pk)).data
            self.assertIsNone(data["ended_at"])

        # Once both have ended, mark ended and close the relay session.
        fb_end = FakeMetaAndRelay(fb_status="VOD")
        with fb_end.patch(FakeYouTube(stage="complete")):
            data = self.client.get(live_url("staff-branch-live-detail", pk=both.pk)).data
        self.assertIsNotNone(data["ended_at"])
        self.assertEqual(fb_end.relay_deleted, ["upcz-alpha-999"])
        both.refresh_from_db()
        self.assertEqual(both.ended_by_name, "YouTube and Facebook")

    def test_end_both_closes_relay_ends_youtube_and_ends_facebook(self):
        both = LiveBroadcast.objects.create(
            branch=self.alpha, destination="both", broadcast_id="bc1", stream_id="st1",
            facebook_video_id="fbvid-1", facebook_watch_url="https://www.facebook.com/upczalpha/videos/fbvid-1/",
            relay_session_id="upcz-alpha-777",
            title="Both Sunday", started_by=self.media, started_by_name="Peter Phiri",
        )
        yt = FakeYouTube()
        fb = FakeMetaAndRelay()
        self.client.force_authenticate(self.media)
        with fb.patch(yt):
            res = self.client.post(live_url("staff-branch-live-end", pk=both.pk))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(fb.relay_deleted, ["upcz-alpha-777"])
        self.assertEqual(fb.fb_ended, ["fbvid-1"])
        self.assertEqual(yt.calls, ["POST liveBroadcasts/transition", "DELETE liveStreams"])
        both.refresh_from_db()
        self.assertIsNotNone(both.ended_at)
        self.assertEqual(StaffChange.objects.get(section="live").action, "ended")

    def test_end_facebook_only_ends_facebook_video(self):
        fb_only = LiveBroadcast.objects.create(
            branch=self.alpha, destination="facebook", broadcast_id=None, stream_id="",
            facebook_video_id="fbvid-1", facebook_watch_url="https://www.facebook.com/upczalpha/videos/fbvid-1/",
            title="FB Sunday", started_by=self.media, started_by_name="Peter Phiri",
        )
        fb = FakeMetaAndRelay()
        self.client.force_authenticate(self.media)
        with fb.patch():
            res = self.client.post(live_url("staff-branch-live-end", pk=fb_only.pk))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(fb.fb_ended, ["fbvid-1"])
        fb_only.refresh_from_db()
        self.assertIsNotNone(fb_only.ended_at)
