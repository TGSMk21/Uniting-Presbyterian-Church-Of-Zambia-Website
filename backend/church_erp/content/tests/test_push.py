"""Push notifications from the server (docs/tasks/T35-push-notifications.md).

Google is never called: FakeFirebase answers as Google's sign-in and FCM's HTTP v1 API do."""
import base64
import json
import logging
from datetime import date, datetime, timedelta
from unittest import mock
from urllib.parse import parse_qs

import httpx
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from church_erp.accounts.models import AppSession
from church_erp.api.app_push import PushDeviceThrottle
from church_erp.content import push
from church_erp.content.models import Announcement, LiveBroadcast, PushDevice, PushMessage, Sermon, SocialPost
from church_erp.content.youtube_sync import sync_branch
from church_erp.workspace.models import Notification

from .test_social_posts import PostsTestCase, posts_url
from .test_youtube_live import app_token_for
from .test_youtube_sync import CHANNEL, FakeYouTube, video

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PEM = KEY.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption(),
).decode()
ACCOUNT = json.dumps({
    "type": "service_account", "project_id": "upcz-test", "private_key_id": "kid-1", "private_key": PEM,
    "client_email": "push@upcz-test.iam.gserviceaccount.com", "token_uri": "https://oauth2.googleapis.com/token",
})
REAL_CLIENT = httpx.Client
TOKEN_A = "phone-a:" + "A" * 140
TOKEN_B = "phone-b:" + "B" * 140
TOKEN_C = "phone-c:" + "C" * 140


def fcm_error(status, name, code=None, message="Request contains an invalid argument."):
    error = {"code": status, "message": message, "status": name}
    if code:
        error["details"] = [{"@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", "errorCode": code}]
    return httpx.Response(status, json={"error": error})


class FakeFirebase:
    """Google's sign-in for service accounts, and FCM's messages:send."""

    def __init__(self):
        self.sent = []  # the "message" of each send
        self.assertions = []
        self.answers = {}  # phone token -> httpx.Response
        self.every_send = None  # an httpx.Response for every send
        self.token_answer = None
        self.down = False

    def handler(self, request):
        if self.down:
            raise httpx.ConnectTimeout("no answer", request=request)
        if request.url.host == "oauth2.googleapis.com":
            assert request.url.path == "/token"
            form = parse_qs(request.content.decode())
            assert form["grant_type"] == ["urn:ietf:params:oauth:grant-type:jwt-bearer"]
            self.assertions.append(form["assertion"][0])
            return self.token_answer or httpx.Response(
                200, json={"access_token": "access-1", "expires_in": 3599, "token_type": "Bearer"})
        assert request.url.host == "fcm.googleapis.com", request.url
        assert request.url.path == "/v1/projects/upcz-test/messages:send"
        assert request.headers["Authorization"] == "Bearer access-1"
        message = json.loads(request.content)["message"]
        self.sent.append(message)
        if self.every_send is not None:
            return self.every_send
        return self.answers.get(message["token"]) or httpx.Response(
            200, json={"name": f"projects/upcz-test/messages/{len(self.sent)}"})

    def client(self, **kwargs):
        return REAL_CLIENT(transport=httpx.MockTransport(self.handler))

    def tokens(self):
        return sorted(message["token"] for message in self.sent)


# A fixed day near today, so sign-ins made in the tests are still current then.
TODAY = date.today() - timedelta(days=1)


def at(day, hour, minute=0):
    return timezone.make_aware(datetime.combine(day, datetime.min.time()).replace(hour=hour, minute=minute))


@override_settings(FCM_SERVICE_ACCOUNT=ACCOUNT)
class PushTestCase(PostsTestCase):
    def setUp(self):
        super().setUp()
        # Daytime in Zambia, whatever the clock says: at night some messages rightly wait.
        clock = mock.patch("django.utils.timezone.now", return_value=at(TODAY, 10))
        clock.start()
        self.addCleanup(clock.stop)
        push.forget_access_token()
        self.addCleanup(push.forget_access_token)
        self.firebase = FakeFirebase()
        self.started = []
        for target, effect in (("_start_thread", self.started.append), ("httpx.Client", self.firebase.client)):
            patcher = mock.patch(f"church_erp.content.push.{target}", side_effect=effect)
            patcher.start()
            self.addCleanup(patcher.stop)

    def phone(self, token, branch=None, live=False, notices=False, user=None, seen=None, **switches):
        session = None
        if user is not None:
            app_token_for(user)
            session = AppSession.objects.filter(user=user).latest("pk")
        return PushDevice.objects.create(
            token=token, branch=branch, live=live, notices=notices, session=session,
            last_seen_at=seen or timezone.now(), **switches,
        )

    def send(self, when=None):
        if when is None:
            return push.send_due()
        with mock.patch("django.utils.timezone.now", return_value=when):
            return push.send_due()


# --- A phone registering --------------------------------------------------------------------------

class RegisteringTests(PushTestCase):
    def setUp(self):
        super().setUp()
        self.app = APIClient()

    def register(self, client=None, **body):
        return (client or self.app).post(reverse("app-devices"), {"token": TOKEN_A, **body}, format="json")

    def test_a_member_registers_with_no_sign_in_and_registering_again_updates_the_same_phone(self):
        answer = self.register(branch="alpha", live=True)
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json(), {"registered": True, "branch": "alpha", "live": True, "daily": False, "events": False, "notices": False,
                                         "staff": False})
        first_seen = PushDevice.objects.get().last_seen_at
        answer = self.register(branch="beta", live=True, notices=True)
        device = PushDevice.objects.get()
        self.assertEqual((device.branch, device.live, device.notices, device.session), (self.beta, True, True, None))
        self.assertGreaterEqual(device.last_seen_at, first_seen)

    def test_a_bad_token_or_an_unknown_branch_is_refused_in_plain_words(self):
        for token in ("", "short", "has spaces in it and is long enough to pass", "x" * 513, 12345):
            answer = self.app.post(reverse("app-devices"), {"token": token, "branch": "alpha", "live": True}, format="json")
            self.assertEqual(answer.status_code, 400)
            self.assertEqual(answer.json(), {"token": ["This phone's notification address isn't valid. Please try again."]})
        answer = self.register(branch="nowhere", live=True)
        self.assertEqual(answer.status_code, 400)
        self.assertEqual(answer.json(), {"branch": ["That branch wasn't found. Please choose your branch again."]})
        self.assertFalse(PushDevice.objects.exists())

    def test_turning_both_off_forgets_the_phone(self):
        self.register(branch="alpha", live=True)
        answer = self.register(branch="alpha", live=False, notices=False)
        self.assertEqual(answer.json(), {"registered": False})
        self.assertFalse(PushDevice.objects.exists())

    def test_with_no_branch_nothing_is_turned_on(self):
        answer = self.register(live=True, notices=True)
        self.assertEqual(answer.json(), {"registered": False})

    def test_a_staff_member_signed_in_on_the_app_is_linked_to_the_phone(self):
        staff_app = APIClient()
        staff_app.credentials(HTTP_AUTHORIZATION=f"Bearer {app_token_for(self.minister)}")
        answer = self.register(staff_app, branch="alpha")
        self.assertEqual(answer.json(), {"registered": True, "branch": "alpha", "live": False, "daily": False, "events": False, "notices": False,
                                         "staff": True})
        self.assertEqual(PushDevice.objects.get().session.user, self.minister)
        # The website's own sign-in is not an app sign-in.
        self.client.force_authenticate(self.minister)
        answer = self.client.post(reverse("app-devices"), {"token": TOKEN_B, "branch": "alpha", "live": True}, format="json")
        self.assertEqual(PushDevice.objects.get(token=TOKEN_B).session, None)
        # Registering again as a member, after signing out, unlinks it.
        self.register(branch="alpha", notices=True)
        self.assertIsNone(PushDevice.objects.get(token=TOKEN_A).session)

    def test_an_ended_app_sign_in_is_refused(self):
        staff_app = APIClient()
        staff_app.credentials(HTTP_AUTHORIZATION=f"Bearer {app_token_for(self.minister)}")
        AppSession.objects.update(ended_at=timezone.now())
        self.assertEqual(self.register(staff_app, branch="alpha").status_code, 401)

    def test_forgetting_a_phone(self):
        self.register(branch="alpha", live=True)
        self.assertEqual(self.app.post(reverse("app-devices-forget"), {"token": TOKEN_A}, format="json").status_code, 204)
        self.assertFalse(PushDevice.objects.exists())
        # A phone the server doesn't know, or nonsense, answers the same.
        self.assertEqual(self.app.post(reverse("app-devices-forget"), {"token": "?"}, format="json").status_code, 204)

    def test_registering_is_rate_limited_per_address(self):
        with mock.patch.object(PushDeviceThrottle, "rate", "2/hour", create=True):
            codes = [self.register(branch="alpha", live=True).status_code for _ in range(3)]
            forget = self.app.post(reverse("app-devices-forget"), {"token": TOKEN_A}, format="json")
        self.assertEqual(codes, [200, 200, 429])
        self.assertEqual(forget.status_code, 429)


# --- Live now --------------------------------------------------------------------------------------

class LiveTests(PushTestCase):
    def setUp(self):
        super().setUp()
        self.phone(TOKEN_A, self.alpha, live=True)
        self.phone(TOKEN_B, self.alpha, notices=True)  # notices only
        self.phone(TOKEN_C, self.beta, live=True)  # another branch

    def broadcast(self, privacy="public", ended=False):
        return LiveBroadcast.objects.create(
            branch=self.alpha, broadcast_id="bc-live-1", stream_id="st1", title="Sunday service",
            privacy=privacy, ended_at=timezone.now() if ended else None,
        )

    def test_youtube_showing_the_picture_tells_members_who_asked_once(self):
        broadcast = self.broadcast()
        self.as_user(self.minister)
        url = reverse("staff-branch-live-detail", args=["alpha", broadcast.pk])
        with mock.patch("church_erp.content.youtube_live_views.youtube_state",
                        return_value={"stage": "live", "health": "good"}):
            with self.captureOnCommitCallbacks(execute=True):
                self.client.get(url)
            self.client.get(url)
        message = PushMessage.objects.get()
        self.assertEqual((message.kind, message.key, message.branch), ("live", "live:bc-live-1", self.alpha))
        self.assertEqual(len(self.started), 1, "sent straight away, in the background")
        self.assertEqual(self.send(), {"sent": 1, "dropped": 0, "reached": 1})
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])
        sent = self.firebase.sent[0]
        self.assertEqual(sent["notification"], {"title": f"{self.alpha.name} is live now", "body": "Sunday service"})
        self.assertEqual(sent["data"], {"open": "live", "branch": "alpha"})
        self.assertEqual(sent["android"]["priority"], "high")
        self.assertEqual(sent["android"]["notification"]["channel_id"], "live")
        self.assertEqual(self.send()["sent"], 0, "once only")

    def test_waiting_or_starting_tells_nobody(self):
        broadcast = self.broadcast()
        self.as_user(self.minister)
        with mock.patch("church_erp.content.youtube_live_views.youtube_state",
                        return_value={"stage": "starting", "health": ""}):
            self.client.get(reverse("staff-branch-live-detail", args=["alpha", broadcast.pk]))
        self.assertFalse(PushMessage.objects.exists())

    def test_an_unlisted_service_is_never_announced(self):
        self.broadcast(privacy="unlisted")
        self.assertIsNone(push.queue_live(self.alpha, "bc-live-1", "Sunday service", "unlisted"))
        # Not even when the YouTube check sees it.
        self.assertIsNone(push.queue_live(self.alpha, "bc-live-1", "Sunday service"))
        self.assertFalse(PushMessage.objects.exists())

    def test_the_youtube_check_tells_members_when_a_service_has_just_gone_live(self):
        self.alpha.youtube_channel_id = CHANNEL
        self.alpha.save()
        youtube = FakeYouTube([video("vid-live-1", title="Morning worship", state="live")])
        with override_settings(YOUTUBE_API_KEY="test-key"):
            for _ in range(2):  # still live the second time: not told again
                sync_branch(self.alpha, client=REAL_CLIENT(transport=httpx.MockTransport(youtube.handler)))
        message = PushMessage.objects.get()
        self.assertEqual((message.key, message.body), ("live:vid-live-1", "Morning worship"))
        self.send()
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])

    def test_a_service_that_ended_before_it_went_or_two_hours_later_is_dropped(self):
        broadcast = self.broadcast()
        push.queue_live(self.alpha, broadcast.broadcast_id, broadcast.title)
        broadcast.ended_at = timezone.now()
        broadcast.save()
        self.assertEqual(self.send(), {"sent": 0, "dropped": 1, "reached": 0})
        self.assertEqual(PushMessage.objects.get().outcome, "dropped")

        Sermon.objects.create(branch=self.alpha, title="Live", video_id="vid-2", preached_at=timezone.now(), is_live=True)
        push.queue_live(self.alpha, "vid-2", "Live")
        PushMessage.objects.filter(key="live:vid-2").update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.send()["dropped"], 1)
        self.assertEqual(self.firebase.sent, [])


# --- Notices ---------------------------------------------------------------------------------------

class NoticeTests(PushTestCase):
    def setUp(self):
        super().setUp()
        self.phone(TOKEN_A, self.alpha, notices=True)
        self.phone(TOKEN_B, self.alpha, live=True)  # live only
        self.phone(TOKEN_C, self.beta, notices=True)

    def make(self, when, **body):
        values = {"title": "Choir practice moves", "body": "From this week the choir meets on Thursday at 18:00 in the hall.",
                  "starts_on": str(timezone.localtime(when).date()), "send_to_phones": True, **body}
        values = {key: value for key, value in values.items() if value is not None}
        with mock.patch("django.utils.timezone.now", return_value=when):
            with self.captureOnCommitCallbacks(execute=True):
                return self.client.post(reverse("staff-announcements-list", args=["alpha"]), values, format="json")

    def test_a_notice_saved_for_phones_goes_to_members_who_turned_notices_on(self):
        now = at(TODAY, 10)
        answer = self.make(now)
        self.assertEqual(answer.status_code, 201)
        self.assertTrue(answer.json()["send_to_phones"])
        self.assertEqual(answer.json()["phones"]["state"], "waiting")
        self.assertEqual(len(self.started), 1)
        message = PushMessage.objects.get()
        self.assertEqual((message.kind, message.send_after), ("notice", now))
        self.assertEqual(self.send(now)["reached"], 1)
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])
        sent = self.firebase.sent[0]
        self.assertEqual(sent["notification"]["title"], "Choir practice moves")
        self.assertEqual(sent["data"], {"open": "notice", "branch": "alpha", "id": str(answer.json()["id"])})
        self.assertEqual(sent["android"]["notification"]["channel_id"], "notices")
        self.assertEqual(sent["android"]["priority"], "normal")
        notice = self.client.get(reverse("staff-announcements-detail", args=["alpha", answer.json()["id"]])).json()
        self.assertEqual((notice["phones"]["state"], notice["phones"]["count"]), ("sent", 1))

    def test_without_the_choice_nothing_is_sent(self):
        answer = self.make(at(TODAY, 10), send_to_phones=False)
        self.assertIsNone(answer.json()["phones"])
        answer = self.make(at(TODAY, 10), send_to_phones=None)
        self.assertEqual(answer.status_code, 201)
        self.assertFalse(answer.json()["send_to_phones"], "off unless chosen")
        self.assertFalse(PushMessage.objects.exists())
        self.assertEqual(self.started, [])

    def test_a_notice_saved_at_night_waits_for_seven_and_a_later_one_for_its_first_morning(self):
        self.make(at(TODAY, 22, 30))
        self.make(at(TODAY, 5), title="Early")
        self.make(at(TODAY, 10), title="Later", starts_on=str(TODAY + timedelta(days=5)))
        times = dict(PushMessage.objects.values_list("title", "send_after"))
        self.assertEqual(times["Choir practice moves"], at(TODAY + timedelta(days=1), 7))
        self.assertEqual(times["Early"], at(TODAY, 7))
        self.assertEqual(times["Later"], at(TODAY + timedelta(days=5), 7))
        self.assertEqual(self.started, [], "nothing is due yet")

    def test_a_waiting_message_follows_changes_and_a_deleted_notice_is_never_sent(self):
        answer = self.make(at(TODAY, 10), starts_on=str(timezone.localdate() + timedelta(days=5)))
        url = reverse("staff-announcements-detail", args=["alpha", answer.json()["id"]])
        self.client.patch(url, {"title": "Choir practice moves to Thursday", "send_to_phones": False}, format="json")
        message = PushMessage.objects.get()
        self.assertEqual(message.title, "Choir practice moves to Thursday")
        self.assertTrue(Announcement.objects.get().send_to_phones, "chosen once, when made")
        self.client.delete(url)
        message.refresh_from_db()
        self.assertEqual(message.outcome, "dropped")

    def test_a_notice_past_its_last_day_is_dropped(self):
        notice = Announcement.objects.create(branch=self.alpha, title="Old", body="Gone", starts_on=date(2026, 1, 1),
                                             ends_on=date(2026, 1, 2), send_to_phones=True)
        push.queue_notice(notice)
        self.assertEqual(self.send(), {"sent": 0, "dropped": 1, "reached": 0})
        self.assertEqual(self.firebase.sent, [])


# --- Staff -----------------------------------------------------------------------------------------

class StaffTests(PushTestCase):
    def setUp(self):
        super().setUp()
        self.minister_phone = self.phone(TOKEN_A, self.alpha, user=self.minister)
        self.editor_phone = self.phone(TOKEN_B, self.alpha, user=self.editor)

    def test_a_post_sent_for_approval_reaches_the_ministers_phone_and_bell(self):
        post = self.post()
        with self.captureOnCommitCallbacks(execute=True):
            self.act("submit", post.pk)
        self.assertTrue(Notification.objects.filter(person=self.minister, kind="social").exists())
        self.send()
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])
        sent = self.firebase.sent[0]
        self.assertEqual(sent["notification"], {"title": "A post to approve",
                                                "body": "Choir practice: waiting for your approval."})
        self.assertEqual(sent["data"], {"postId": str(post.pk), "scope": "alpha"})
        self.assertEqual(sent["android"]["notification"]["channel_id"], "staff")

    def test_sent_back_and_approved_reach_the_writer(self):
        post = self.post(status="waiting", written_by=self.editor)
        self.as_user(self.minister)
        self.act("send-back", post.pk, {"note": "Please add the time."})
        self.client.force_authenticate(self.editor)
        self.act("submit", post.pk)
        self.as_user(self.minister)
        self.act("approve", post.pk)
        self.send()
        titles = [(m["token"], m["notification"]["title"], m["notification"]["body"]) for m in self.firebase.sent]
        self.assertEqual(sorted(titles), sorted([
            (TOKEN_B, "Your post was sent back", "Choir practice: sent back. Please add the time."),
            (TOKEN_A, "A post to approve", "Choir practice: waiting for your approval."),
            (TOKEN_B, "Your post was approved", "Choir practice: approved by Mary Banda."),
        ]))

    def test_an_approved_post_changed_goes_back_to_the_minister(self):
        post = self.approved(written_by=self.editor)
        self.client.patch(posts_url("alpha", "detail", post.pk), {"whatsapp_text": "Come early"}, format="json")
        self.send()
        self.assertEqual([m["notification"]["body"] for m in self.firebase.sent],
                         ["Choir practice: changed, and waiting for your approval."])

    def test_a_minister_approving_their_own_post_tells_nobody(self):
        self.as_user(self.minister)
        post = self.post(written_by=self.minister)
        self.act("submit", post.pk)
        self.assertEqual(SocialPost.objects.get().status, "approved")
        self.assertFalse(PushMessage.objects.exists())

    def test_only_phones_still_signed_in_are_told(self):
        AppSession.objects.filter(user=self.minister).update(ended_at=timezone.now())
        self.act("submit", self.post().pk)
        self.assertFalse(PushMessage.objects.exists(), "nothing queued for someone with no phone signed in")
        # Signed in when queued, signed out by the time it goes.
        AppSession.objects.filter(user=self.minister).update(ended_at=None)
        self.act("submit", self.post(title="Second").pk)
        AppSession.objects.filter(user=self.minister).update(ended_at=timezone.now())
        self.assertEqual(self.send(), {"sent": 1, "dropped": 0, "reached": 0})
        self.assertEqual(self.firebase.sent, [])

    def test_a_national_post_goes_to_the_national_admins_and_a_branch_without_a_minister_too(self):
        self.phone(TOKEN_C, None, user=self.superuser)
        self.client.force_authenticate(self.national)
        national = SocialPost.objects.create(branch=None, title="Synod", facebook_text="Come", whatsapp_text="Come")
        self.act("submit", national.pk, scope="national")
        self.minister.is_active = False
        self.minister.save()
        self.client.force_authenticate(self.editor)
        self.act("submit", self.post(title="No minister").pk)
        self.send()
        self.assertEqual([(m["token"], m["data"]["scope"]) for m in self.firebase.sent],
                         [(TOKEN_C, "national"), (TOKEN_C, "alpha")])

    def test_at_night_staff_messages_wait_until_six(self):
        night = at(TODAY, 23)
        with mock.patch("django.utils.timezone.now", return_value=night):
            self.act("submit", self.post().pk)
        self.assertEqual(PushMessage.objects.get().send_after, at(TODAY + timedelta(days=1), 6))
        self.assertEqual(self.send(night)["sent"], 0, "not before six")

    def test_facebook_problems_from_t34_reach_the_phone_with_the_post(self):
        from church_erp.content import facebook_pages
        post = self.approved(written_by=self.editor, planned_by=self.editor)
        facebook_pages._tell_planner(post, "Facebook refused it. Please share it from the phone.")
        self.send()
        self.assertEqual([(m["token"], m["notification"]["title"], m["data"]) for m in self.firebase.sent],
                         [(TOKEN_B, "Facebook", {"postId": str(post.pk), "scope": "alpha"})])


# --- Sending ---------------------------------------------------------------------------------------

class SendingTests(PushTestCase):
    def setUp(self):
        super().setUp()
        self.phone(TOKEN_A, self.alpha, live=True)
        self.phone(TOKEN_B, self.alpha, live=True)
        self.phone(TOKEN_C, self.alpha, live=True)
        Sermon.objects.create(branch=self.alpha, title="Live", video_id="vid-1", preached_at=timezone.now(), is_live=True)
        Sermon.objects.create(branch=self.alpha, title="Live too", video_id="vid-2", preached_at=timezone.now(), is_live=True)

    def test_phones_google_says_are_gone_are_forgotten_and_others_kept(self):
        self.firebase.answers = {
            TOKEN_A: fcm_error(404, "NOT_FOUND", "UNREGISTERED", "Requested entity was not found."),
            TOKEN_B: fcm_error(400, "INVALID_ARGUMENT", "INVALID_ARGUMENT",
                               "The registration token is not a valid FCM registration token"),
            TOKEN_C: fcm_error(500, "INTERNAL", "INTERNAL", "Internal error."),
        }
        push.queue_live(self.alpha, "vid-1", "Live")
        self.assertEqual(self.send(), {"sent": 1, "dropped": 0, "reached": 0})
        self.assertEqual(list(PushDevice.objects.values_list("token", flat=True)), [TOKEN_C])

    def test_a_payload_problem_doesnt_forget_the_phone(self):
        self.firebase.every_send = fcm_error(400, "INVALID_ARGUMENT", "INVALID_ARGUMENT", "Invalid value at 'message.data'.")
        push.queue_live(self.alpha, "vid-1", "Live")
        self.send()
        self.assertEqual(PushDevice.objects.count(), 3)

    def test_a_refused_key_leaves_messages_waiting_for_the_next_call(self):
        self.firebase.every_send = fcm_error(401, "UNAUTHENTICATED", "THIRD_PARTY_AUTH_ERROR", "Bad credentials.")
        push.queue_live(self.alpha, "vid-1", "Live")
        with self.assertLogs("church_erp.content.push", logging.WARNING) as logs:
            counts = self.send()
        self.assertEqual(counts, {"sent": 0, "dropped": 0, "reached": 0, "refused": True})
        self.assertIsNone(PushMessage.objects.get().finished_at)
        self.assertNotIn("access-1", "\n".join(logs.output))
        self.firebase.every_send = None
        self.firebase.sent.clear()
        self.assertEqual(self.send()["reached"], 3)

    def test_googles_sign_in_refusing_or_not_answering_sends_nothing_and_logs_no_secret(self):
        push.queue_live(self.alpha, "vid-1", "Live")
        self.firebase.token_answer = httpx.Response(400, json={"error": "invalid_grant", "error_description": "Invalid JWT"})
        with self.assertLogs("church_erp.content.push", logging.WARNING) as logs:
            self.assertTrue(self.send()["refused"])
        self.firebase.token_answer = None
        self.firebase.down = True
        with self.assertLogs("church_erp.content.push", logging.WARNING) as more:
            self.assertTrue(self.send()["refused"])
        written = "\n".join(logs.output + more.output)
        self.assertIn("Google's sign-in refused the key (400).", written)
        self.assertIn("Google's sign-in didn't answer (ConnectTimeout).", written)
        for secret in ("PRIVATE KEY", PEM[60:100], self.firebase.assertions[0]):
            self.assertNotIn(secret, written)
        self.assertEqual(self.firebase.sent, [])

    def test_the_access_token_is_kept_for_the_next_messages(self):
        push.queue_live(self.alpha, "vid-1", "Live")
        push.queue_live(self.alpha, "vid-2", "Live too")
        self.assertEqual(self.send(), {"sent": 2, "dropped": 0, "reached": 6})
        self.assertEqual(len(self.firebase.assertions), 1)

    def test_the_sign_in_is_a_jwt_signed_with_the_service_accounts_key(self):
        push.queue_live(self.alpha, "vid-1", "Live")
        self.send()
        header, claims, signature = self.firebase.assertions[0].split(".")

        def decode(part):
            return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))
        self.assertEqual(json.loads(decode(header)), {"alg": "RS256", "typ": "JWT", "kid": "kid-1"})
        body = json.loads(decode(claims))
        self.assertEqual(body["iss"], "push@upcz-test.iam.gserviceaccount.com")
        self.assertEqual(body["aud"], "https://oauth2.googleapis.com/token")
        self.assertEqual(body["scope"], "https://www.googleapis.com/auth/firebase.messaging")
        self.assertEqual(body["exp"] - body["iat"], 3600)
        KEY.public_key().verify(decode(signature), f"{header}.{claims}".encode(), padding.PKCS1v15(), hashes.SHA256())

    def test_not_set_up_sends_nothing_and_stale_messages_are_dropped(self):
        with override_settings(FCM_SERVICE_ACCOUNT=""):
            with self.captureOnCommitCallbacks(execute=True):
                push.queue_live(self.alpha, "vid-1", "Live")
            self.assertEqual(self.started, [], "nothing started without a key")
            self.assertEqual(self.send(), {"sent": 0, "dropped": 0, "reached": 0})
            PushMessage.objects.update(expires_at=timezone.now())
            self.assertEqual(self.send()["dropped"], 1)
        with override_settings(FCM_SERVICE_ACCOUNT='{"project_id": "x"}'):
            with self.assertLogs("church_erp.content.push", logging.WARNING):
                self.assertFalse(push.configured())
        self.assertEqual(self.firebase.sent, [])

    def test_the_regular_call_sends_what_is_due(self):
        push.queue_live(self.alpha, "vid-1", "Live")
        with override_settings(SYNC_TOKEN="sync-secret"), mock.patch("church_erp.api.views.sync_youtube_sermons",
                                                                    return_value={}):
            answer = self.client.post(reverse("sync-youtube"), HTTP_X_SYNC_TOKEN="sync-secret")
        self.assertEqual(answer.json()["push"], {"sent": 1, "dropped": 0, "reached": 3})

    def test_phones_not_seen_for_90_days_and_phones_with_nothing_on_are_forgotten(self):
        PushDevice.objects.filter(token=TOKEN_A).update(last_seen_at=timezone.now() - timedelta(days=91))
        PushDevice.objects.filter(token=TOKEN_B).update(live=False)
        signed_in = self.phone("phone-d:" + "D" * 140, self.alpha, user=self.minister)
        push.send_due()
        self.assertEqual(sorted(PushDevice.objects.values_list("token", flat=True)), sorted([TOKEN_C, signed_in.token]))
        AppSession.objects.update(ended_at=timezone.now())
        push.send_due()
        self.assertEqual(list(PushDevice.objects.values_list("token", flat=True)), [TOKEN_C])

    def test_a_second_sender_never_sends_the_same_message(self):
        push.queue_live(self.alpha, "vid-1", "Live")
        message = PushMessage.objects.get()
        message.finished_at, message.outcome = timezone.now(), "sent"
        message.save()
        self.assertEqual(self.send()["sent"], 0)
        self.assertEqual(self.firebase.sent, [])
