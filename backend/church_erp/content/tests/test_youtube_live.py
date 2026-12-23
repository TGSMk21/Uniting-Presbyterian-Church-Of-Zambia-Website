"""Going live on a branch's YouTube channel from the app (T31)."""
import json
from unittest import mock
from urllib.parse import parse_qs

import httpx
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from church_erp.content import youtube_connect
from church_erp.content.models import LiveBroadcast, YouTubeConnection
from church_erp.core.models import StaffChange

from .test_staff_content import StaffContentTestCase, staff

INGEST = {
    "streamName": "abcd-efgh-ijkl-mnop",
    "ingestionAddress": "rtmp://a.rtmp.youtube.com/live2",
    "rtmpsIngestionAddress": "rtmps://a.rtmps.youtube.com/live2",
}
INGEST_URL = "rtmps://a.rtmps.youtube.com/live2/abcd-efgh-ijkl-mnop"


def google_error(status, reason):
    return httpx.Response(status, json={"error": {"code": status, "errors": [{"reason": reason}], "message": reason}})


class FakeYouTube:
    """Google's token address and YouTube's live addresses, as far as going live uses them."""

    def __init__(self, fail=None, stage="live", health="good", down=False, refresh_error=None, transition=None,
                 ids=("bc1", "st1")):
        self.ids = ids
        self.fail = fail or {}  # "METHOD path" -> (status, reason)
        self.stage = stage
        self.health = health
        self.down = down
        self.refresh_error = refresh_error
        self.transition = transition  # (status, reason) for liveBroadcasts/transition
        self.calls = []
        self.bodies = {}
        self.deleted = []

    def handler(self, request):
        if self.down:
            raise httpx.ConnectTimeout("no answer", request=request)
        if str(request.url) == youtube_connect.TOKEN_URL:
            if self.refresh_error:
                return httpx.Response(400, json={"error": self.refresh_error})
            return httpx.Response(200, json={"access_token": "short-lived", "expires_in": 3599})
        assert request.headers["Authorization"] == "Bearer short-lived"
        path = request.url.path.split("/youtube/v3/", 1)[1]
        key = f"{request.method} {path}"
        self.calls.append(key)
        if request.content:
            self.bodies[key] = json.loads(request.content)
        if key in self.fail:
            return google_error(*self.fail[key])
        params = parse_qs(request.url.query.decode())
        if request.method == "DELETE":
            self.deleted.append((path, params["id"][0]))
            return httpx.Response(204)
        if key == "POST liveBroadcasts":
            return httpx.Response(200, json={"id": self.ids[0]})
        if key == "POST liveStreams":
            return httpx.Response(200, json={"id": self.ids[1], "cdn": {"ingestionInfo": INGEST}})
        if key == "POST liveBroadcasts/bind":
            self.bodies["bind"] = params
            return httpx.Response(200, json={"id": params["id"][0]})
        if key == "POST liveBroadcasts/transition":
            if self.transition:
                return google_error(*self.transition)
            self.bodies["transition"] = params
            return httpx.Response(200, json={"id": params["id"][0], "status": {"lifeCycleStatus": "complete"}})
        if key == "GET liveBroadcasts":
            items = [] if self.stage is None else [{"id": params["id"][0], "status": {"lifeCycleStatus": self.stage}}]
            return httpx.Response(200, json={"items": items})
        if key == "GET liveStreams":
            if params["part"] == ["cdn"]:
                return httpx.Response(200, json={"items": [{"id": params["id"][0], "cdn": {"ingestionInfo": INGEST}}]})
            return httpx.Response(200, json={"items": [{"status": {"healthStatus": {"status": self.health}}}]})
        return httpx.Response(404)

    def patch(self):
        return mock.patch(
            "church_erp.content.youtube_live.httpx.Client",
            return_value=httpx.Client(transport=httpx.MockTransport(self.handler)),
        )


def live_url(name="staff-branch-live", scope="alpha", pk=None):
    return reverse(name, args=[scope] if pk is None else [scope, pk])


@override_settings(GOOGLE_OAUTH_CLIENT_ID="client-id", GOOGLE_OAUTH_CLIENT_SECRET="client-secret")
class GoLiveTests(StaffContentTestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.minister = staff("minister", cls.alpha, role="branch_admin", first_name="Grace", last_name="Banda")
        cls.media = staff("media", cls.alpha, may_go_live=True, first_name="Peter", last_name="Phiri")
        cls.beta_media = staff("beta_media", cls.beta, may_go_live=True)
        cls.national = staff("national", None, role="super_admin", is_superuser=True)
        YouTubeConnection.objects.create(
            branch=cls.alpha, channel_id="UC" + "a" * 22, channel_title="UPCZ Alpha",
            refresh_token=youtube_connect.seal("refresh-1"), connected_at=timezone.now(),
        )

    def go(self, user, fake, body=None):
        self.client.force_authenticate(user)
        with fake.patch():
            return self.client.post(live_url("staff-branch-live-start"),
                                    body or {"title": "Sunday service, 20 December"}, format="json")

    def open_one(self, by=None):
        by = by or self.minister
        return LiveBroadcast.objects.create(
            branch=self.alpha, broadcast_id="bc1", stream_id="st1", title="Sunday service",
            started_by=by, started_by_name=by.get_full_name(),
        )

    # --- Who may go live -----------------------------------------------------------------------

    def test_the_minister_and_the_media_team_may_go_live_and_nobody_else(self):
        for user, allowed in ((self.minister, True), (self.media, True), (self.national, True),
                              (self.editor, False), (self.beta_media, False)):
            with self.subTest(user=user.username):
                self.client.force_authenticate(user)
                answer = self.client.get(live_url())
                if user in (self.editor, self.beta_media):
                    self.assertEqual(answer.status_code, 403)
                    self.assertEqual(answer.data["code"], "not_allowed")
                else:
                    self.assertEqual(answer.data["can_go_live"], allowed)

    def test_people_who_may_not_go_live_cant_start(self):
        for user in (self.editor, self.beta_media):
            with self.subTest(user=user.username):
                fake = FakeYouTube()
                self.assertEqual(self.go(user, fake).status_code, 403)
                self.assertEqual(fake.calls, [])
        self.assertFalse(LiveBroadcast.objects.exists())

    def test_a_superuser_can_start_a_broadcast_for_any_active_branch(self):
        fake = FakeYouTube()
        answer = self.go(self.national, fake)
        self.assertEqual(answer.status_code, 201)
        self.assertEqual(LiveBroadcast.objects.filter(branch=self.alpha).count(), 1)

    def test_a_suspended_media_team_member_cant_go_live(self):
        self.media.is_active = False
        self.media.save()
        from church_erp.content.youtube_live import can_go_live
        self.assertFalse(can_go_live(self.media, self.alpha))

    def test_the_status_says_whether_the_channel_is_connected(self):
        self.client.force_authenticate(self.media)
        data = self.client.get(live_url()).data
        self.assertEqual(data["branch"], {"slug": "alpha", "name": self.alpha.name})
        self.assertTrue(data["connected"])
        self.assertTrue(data["set_up"])
        self.assertEqual(data["channel_title"], "UPCZ Alpha")
        self.assertIsNone(data["current"])

    # --- Starting --------------------------------------------------------------------------------

    def test_start_makes_a_broadcast_and_a_single_use_stream_and_joins_them(self):
        fake = FakeYouTube()
        answer = self.go(self.media, fake, {"title": "  Sunday   service, 20 December ", "privacy": "public"})
        self.assertEqual(answer.status_code, 201, answer.data)
        self.assertEqual(fake.calls, ["POST liveBroadcasts", "POST liveStreams", "POST liveBroadcasts/bind"])
        broadcast = fake.bodies["POST liveBroadcasts"]
        self.assertEqual(broadcast["snippet"]["title"], "Sunday service, 20 December")
        self.assertEqual(broadcast["status"], {"privacyStatus": "public", "selfDeclaredMadeForKids": False})
        details = broadcast["contentDetails"]
        self.assertTrue(details["enableAutoStart"])
        self.assertFalse(details["enableAutoStop"])
        self.assertFalse(details["monitorStream"]["enableMonitorStream"])
        self.assertFalse(fake.bodies["POST liveStreams"]["contentDetails"]["isReusable"])
        self.assertEqual(fake.bodies["bind"]["streamId"], ["st1"])
        # The phone gets the encrypted address, with the key, once and uncached.
        self.assertEqual(answer.data["ingest_url"], INGEST_URL)
        self.assertEqual(answer["Cache-Control"], "no-store")
        self.assertEqual(answer.data["watch_url"], "https://www.youtube.com/watch?v=bc1")
        self.assertTrue(answer.data["yours"])
        row = LiveBroadcast.objects.get()
        self.assertEqual((row.broadcast_id, row.stream_id, row.started_by_name), ("bc1", "st1", "Peter Phiri"))
        # The key is kept nowhere.
        stored = json.dumps(list(LiveBroadcast.objects.values()), default=str)
        self.assertNotIn(INGEST["streamName"], stored)
        change = StaffChange.objects.get(section="live")
        self.assertEqual((change.action, change.target), ("started", "Sunday service, 20 December"))
        self.assertNotIn(INGEST["streamName"], json.dumps(list(StaffChange.objects.values()), default=str))

    def test_only_people_with_the_link_can_watch_when_chosen(self):
        fake = FakeYouTube()
        self.go(self.minister, fake, {"title": "Prayer meeting", "privacy": "unlisted"})
        self.assertEqual(fake.bodies["POST liveBroadcasts"]["status"]["privacyStatus"], "unlisted")
        self.assertEqual(LiveBroadcast.objects.get().privacy, "unlisted")

    def test_a_plain_rtmp_address_is_used_if_youtube_offers_no_encrypted_one(self):
        fake = FakeYouTube()
        with mock.patch.dict(INGEST, {"rtmpsIngestionAddress": ""}):
            answer = self.go(self.minister, fake)
        self.assertEqual(answer.data["ingest_url"], "rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl-mnop")

    def test_a_title_and_who_can_watch_are_checked_before_youtube_is_asked(self):
        for body, field in (({"title": "   "}, "title"), ({"title": "x" * 101}, "title"),
                            ({"title": "<b>Service</b>"}, "title"), ({"title": "Service", "privacy": "private"}, "privacy")):
            with self.subTest(body=body):
                fake = FakeYouTube()
                answer = self.go(self.minister, fake, body)
                self.assertEqual(answer.status_code, 400)
                self.assertIn(field, answer.data)
                self.assertEqual(fake.calls, [])

    def test_one_live_service_at_a_time_per_branch(self):
        self.open_one()
        fake = FakeYouTube()
        answer = self.go(self.media, fake)
        self.assertEqual(answer.status_code, 409)
        self.assertEqual(answer.data["code"], "already_live")
        self.assertIn("started by Grace Banda", answer.data["detail"])
        self.assertEqual(answer.data["current"]["title"], "Sunday service")
        self.assertFalse(answer.data["current"]["yours"])
        self.assertEqual(fake.calls, [])
        # Another branch isn't held up.
        YouTubeConnection.objects.create(branch=self.beta, channel_id="UC" + "b" * 22,
                                         refresh_token=youtube_connect.seal("refresh-b"),
                                         connected_at=timezone.now())
        self.client.force_authenticate(self.beta_media)
        with FakeYouTube(ids=("bc2", "st2")).patch():
            self.assertEqual(self.client.post(live_url("staff-branch-live-start", "beta"), {"title": "B"},
                                              format="json").status_code, 201)

    def test_a_channel_not_connected_or_needing_connecting_again_is_explained(self):
        connection = YouTubeConnection.objects.get(branch=self.alpha)
        connection.broken_at = timezone.now()
        connection.save()
        answer = self.go(self.minister, FakeYouTube())
        self.assertEqual((answer.status_code, answer.data["code"]), (409, "connect_again"))
        connection.delete()
        answer = self.go(self.minister, FakeYouTube())
        self.assertEqual((answer.status_code, answer.data["code"]), (409, "not_connected"))
        self.assertIn("Details and YouTube", answer.data["detail"])

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="", GOOGLE_OAUTH_CLIENT_SECRET="")
    def test_not_set_up_yet(self):
        answer = self.go(self.minister, FakeYouTube())
        self.assertEqual((answer.status_code, answer.data["code"]), (503, "not_set_up"))

    def test_a_permission_google_no_longer_accepts_marks_the_channel_for_connecting_again(self):
        answer = self.go(self.minister, FakeYouTube(refresh_error="invalid_grant"))
        self.assertEqual(answer.data["code"], "connect_again")
        self.assertIsNotNone(YouTubeConnection.objects.get(branch=self.alpha).broken_at)

    def test_live_streaming_not_switched_on_is_explained_and_nothing_is_left(self):
        fake = FakeYouTube(fail={"POST liveBroadcasts": (403, "liveStreamingNotEnabled")})
        answer = self.go(self.minister, fake)
        self.assertEqual((answer.status_code, answer.data["code"]), (409, "live_not_enabled"))
        self.assertIn("youtube.com/features", answer.data["detail"])
        self.assertFalse(LiveBroadcast.objects.exists())
        self.assertEqual(fake.deleted, [])

    def test_a_failure_part_way_removes_what_was_made_on_youtube(self):
        fake = FakeYouTube(fail={"POST liveBroadcasts/bind": (400, "invalidStream")})
        answer = self.go(self.minister, fake)
        self.assertEqual((answer.status_code, answer.data["code"]), (502, "refused"))
        self.assertEqual(sorted(fake.deleted), [("liveBroadcasts", "bc1"), ("liveStreams", "st1")])
        self.assertFalse(LiveBroadcast.objects.exists())
        self.assertFalse(StaffChange.objects.filter(section="live").exists())

    def test_youtubes_daily_limit_and_youtube_not_answering(self):
        answer = self.go(self.minister, FakeYouTube(fail={"POST liveBroadcasts": (403, "quotaExceeded")}))
        self.assertEqual((answer.status_code, answer.data["code"]), (503, "daily_limit"))
        answer = self.go(self.minister, FakeYouTube(down=True))
        self.assertEqual((answer.status_code, answer.data["code"]), (502, "google_down"))
        answer = self.go(self.minister, FakeYouTube(fail={"POST liveStreams": (403, "insufficientPermissions")}))
        self.assertEqual((answer.status_code, answer.data["code"]), (409, "no_permission"))
        self.assertFalse(LiveBroadcast.objects.exists())

    # --- While live -----------------------------------------------------------------------------

    def test_another_phone_of_the_media_team_can_continue_a_service(self):
        broadcast = self.open_one()
        fake = FakeYouTube()
        self.client.force_authenticate(self.media)
        status = self.client.get(live_url()).data
        self.assertEqual(status["current"]["id"], broadcast.pk)
        with fake.patch():
            answer = self.client.post(live_url("staff-branch-live-resume", pk=broadcast.pk))
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.data["ingest_url"], INGEST_URL)
        self.assertEqual(answer["Cache-Control"], "no-store")
        self.assertEqual(fake.calls, ["GET liveStreams"])

    def test_an_ended_service_cant_be_continued(self):
        broadcast = self.open_one()
        broadcast.ended_at = timezone.now()
        broadcast.save()
        self.client.force_authenticate(self.minister)
        with FakeYouTube().patch():
            answer = self.client.post(live_url("staff-branch-live-resume", pk=broadcast.pk))
        self.assertEqual((answer.status_code, answer.data["code"]), (410, "ended"))

    def test_what_youtube_shows_and_the_streams_health(self):
        broadcast = self.open_one()
        self.client.force_authenticate(self.minister)
        for stage, shown in (("ready", "waiting"), ("liveStarting", "starting"), ("live", "live")):
            with self.subTest(stage=stage), FakeYouTube(stage=stage, health="ok").patch():
                data = self.client.get(live_url("staff-branch-live-detail", pk=broadcast.pk)).data
                self.assertEqual(data["youtube"], {"stage": shown, "health": "ok"})
        with FakeYouTube(stage="complete").patch():
            data = self.client.get(live_url("staff-branch-live-detail", pk=broadcast.pk)).data
        self.assertEqual(data["youtube"]["stage"], "ended")
        broadcast.refresh_from_db()
        self.assertIsNotNone(broadcast.ended_at)
        self.assertEqual(broadcast.ended_by_name, "YouTube")
        self.assertIsNotNone(data["ended_at"])

    # --- Ending ----------------------------------------------------------------------------------

    def end(self, user, broadcast, fake):
        self.client.force_authenticate(user)
        with fake.patch():
            return self.client.post(live_url("staff-branch-live-end", pk=broadcast.pk))

    def test_end_tells_youtube_and_stops_the_key_working(self):
        broadcast = self.open_one()
        fake = FakeYouTube()
        answer = self.end(self.media, broadcast, fake)
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(fake.calls, ["POST liveBroadcasts/transition", "DELETE liveStreams"])
        self.assertEqual(fake.bodies["transition"]["broadcastStatus"], ["complete"])
        self.assertEqual(fake.deleted, [("liveStreams", "st1")])
        broadcast.refresh_from_db()
        self.assertEqual(broadcast.ended_by_name, "Peter Phiri")
        self.assertIsNotNone(answer.data["ended_at"])
        self.assertEqual(StaffChange.objects.get(section="live").action, "ended")
        # Ending twice asks YouTube nothing and records nothing more.
        fake = FakeYouTube()
        self.assertEqual(self.end(self.media, broadcast, fake).status_code, 200)
        self.assertEqual(fake.calls, [])
        self.assertEqual(StaffChange.objects.filter(section="live").count(), 1)

    def test_a_service_that_never_showed_is_removed_from_the_channel(self):
        broadcast = self.open_one()
        fake = FakeYouTube(stage="ready", transition=(403, "invalidTransition"))
        self.end(self.minister, broadcast, fake)
        self.assertIn(("liveBroadcasts", "bc1"), fake.deleted)
        self.assertIn(("liveStreams", "st1"), fake.deleted)

    def test_a_service_youtube_already_finished_keeps_its_recording(self):
        broadcast = self.open_one()
        fake = FakeYouTube(stage="complete", transition=(403, "redundantTransition"))
        self.end(self.minister, broadcast, fake)
        self.assertEqual(fake.deleted, [("liveStreams", "st1")])

    def test_youtube_not_hearing_the_end_keeps_the_service_open_to_try_again(self):
        broadcast = self.open_one()
        answer = self.end(self.minister, broadcast, FakeYouTube(down=True))
        self.assertEqual((answer.status_code, answer.data["code"]), (502, "google_down"))
        broadcast.refresh_from_db()
        self.assertIsNone(broadcast.ended_at)
        answer = self.end(self.minister, broadcast, FakeYouTube(transition=(403, "quotaExceeded")))
        self.assertEqual(answer.data["code"], "daily_limit")
        broadcast.refresh_from_db()
        self.assertIsNone(broadcast.ended_at)

    def test_a_disconnected_channel_still_lets_the_service_end_here(self):
        broadcast = self.open_one()
        YouTubeConnection.objects.filter(branch=self.alpha).delete()
        fake = FakeYouTube()
        self.assertEqual(self.end(self.minister, broadcast, fake).status_code, 200)
        self.assertEqual(fake.calls, [])
        broadcast.refresh_from_db()
        self.assertIsNotNone(broadcast.ended_at)

    def test_a_national_admin_can_end_a_service_a_phone_left_running(self):
        broadcast = self.open_one()
        self.assertEqual(self.end(self.national, broadcast, FakeYouTube()).status_code, 200)
        broadcast.refresh_from_db()
        self.assertIsNotNone(broadcast.ended_at)

    def test_another_branchs_service_isnt_reachable_through_your_own(self):
        broadcast = self.open_one()
        self.client.force_authenticate(self.beta_media)
        with FakeYouTube().patch():
            answer = self.client.post(live_url("staff-branch-live-end", "beta", pk=broadcast.pk))
        self.assertEqual(answer.status_code, 404)
        broadcast.refresh_from_db()
        self.assertIsNone(broadcast.ended_at)


def app_token_for(user):
    """An access token from a phone signed in as `user` (T27)."""
    from datetime import timedelta
    from church_erp.accounts.app_sessions import access_for
    from church_erp.accounts.models import AppSession
    session = AppSession.objects.create(
        user=user, device_name="Test phone", refresh_hash=f"hash-{user.pk}-{AppSession.objects.count()}",
        last_used_at=timezone.now(), expires_at=timezone.now() + timedelta(days=30),
    )
    return access_for(session)


class MayGoLiveSwitchTests(StaffContentTestCase):
    """The "May go live" switch on a person's staff page (T31)."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.minister = staff("minister", cls.alpha, role="branch_admin")
        cls.beta_editor = staff("beta_editor", cls.beta)
        cls.national = staff("national", None, role="super_admin", is_superuser=True)

    def switch(self, viewer, person, on=True, **more):
        self.client.force_authenticate(viewer)
        return self.client.patch(reverse("staff-people-detail", args=[person.pk]),
                                 {"may_go_live": on, **more}, format="json")

    def test_the_minister_names_their_branchs_media_team(self):
        answer = self.switch(self.minister, self.editor)
        self.assertEqual(answer.status_code, 200)
        self.assertTrue(answer.data["may_go_live"])
        self.editor.refresh_from_db()
        self.assertTrue(self.editor.may_go_live)
        change = StaffChange.objects.get(section="people")
        self.assertEqual(change.changes, ["may_go_live"])
        self.assertEqual(self.switch(self.minister, self.editor, on=False).data["may_go_live"], False)

    def test_not_for_another_branchs_people_and_not_by_editors(self):
        self.assertIn(self.switch(self.minister, self.beta_editor).status_code, (403, 404))
        self.assertEqual(self.switch(self.editor, self.minister).status_code, 403)
        self.beta_editor.refresh_from_db()
        self.assertFalse(self.beta_editor.may_go_live)

    def test_moving_to_another_branch_switches_it_off(self):
        self.switch(self.national, self.editor)
        self.client.force_authenticate(self.national)
        answer = self.client.patch(reverse("staff-people-detail", args=[self.editor.pk]), {"branch": "beta"}, format="json")
        self.assertEqual(answer.status_code, 200)
        self.assertFalse(answer.data["may_go_live"])

    def test_the_app_knows_who_may_go_live_and_where(self):
        for user, expected in ((self.minister, "alpha"), (self.editor, None)):
            with self.subTest(user=user.username):
                self.client.force_authenticate(None)
                token = app_token_for(user)
                data = self.client.get(reverse("app-staff-me"), HTTP_AUTHORIZATION=f"Bearer {token}").data
                self.assertEqual((data["go_live"] or {}).get("slug"), expected)
        self.editor.may_go_live = True
        self.editor.save()
        token = app_token_for(self.editor)
        data = self.client.get(reverse("app-staff-me"), HTTP_AUTHORIZATION=f"Bearer {token}").data
        self.assertEqual(data["go_live"], {"slug": "alpha", "name": self.alpha.name})
        self.assertEqual(data["go_live_branches"], [{"slug": "alpha", "name": self.alpha.name}])

        su_token = app_token_for(self.national)
        su_data = self.client.get(reverse("app-staff-me"), HTTP_AUTHORIZATION=f"Bearer {su_token}").data
        self.assertEqual(su_data["go_live"]["slug"], "alpha")
        self.assertEqual([b["slug"] for b in su_data["go_live_branches"]], ["alpha", "beta"])
