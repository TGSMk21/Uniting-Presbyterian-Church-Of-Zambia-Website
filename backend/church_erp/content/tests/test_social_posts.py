"""Posts for Facebook and WhatsApp (docs/design/SOCIAL.md, stage 1, T32).

A post is made by itself when a branch publishes a notice, an event, a sermon, a daily message
or goes live. Writers (content editors, the minister, the media team) edit, plan and mark where
it went; the branch's minister approves. Branches also record their Facebook page and WhatsApp
channel."""
import io
import os
import shutil
import tempfile
from datetime import date, datetime, time, timedelta
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase

from church_erp.ai_messages.models import DailyMessage
from church_erp.content import social_posts
from church_erp.content.models import (
    Activity, ActivityPhoto, Announcement, LiveBroadcast, Sermon, SocialPost,
)
from church_erp.core.models import Minister, StaffChange
from church_erp.core.tests.helpers import make_branch

from .test_staff_content import staff

MEDIA = tempfile.mkdtemp(prefix="social-posts-")
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage", "OPTIONS": {"location": MEDIA, "base_url": "/media/"}},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    "private": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
}


def jpeg(name="picture.jpg"):
    data = io.BytesIO()
    Image.new("RGB", (60, 40), "green").save(data, "JPEG")
    return SimpleUploadedFile(name, data.getvalue(), content_type="image/jpeg")


def posts_url(scope="alpha", name="list", pk=None):
    return reverse(f"staff-posts-{name}", args=[scope] + ([pk] if pk else []))


@override_settings(SITE_URL="https://upcz.example", STORAGES=STORAGES)
class PostsTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.alpha = make_branch("alpha")
        cls.beta = make_branch("beta")
        cls.editor = staff("editor", cls.alpha, first_name="Peter", last_name="Mwale")
        cls.minister = staff("minister", cls.alpha, role="branch_admin", first_name="Mary", last_name="Banda")
        cls.media = staff("media", cls.alpha, role="elder", may_go_live=True)
        cls.elder = staff("elder", cls.alpha, role="elder")
        cls.finance = staff("finance", cls.alpha, role="finance_admin")
        cls.other_minister = staff("beta_minister", cls.beta, role="branch_admin")
        cls.national = staff("national", None, role="super_admin")
        cls.superuser = staff("root", None, role="super_admin", is_superuser=True)
        cls.rev = Minister.objects.create(branch=cls.alpha, name="Rev. Mary Banda", account=cls.minister)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client.force_authenticate(self.editor)

    def as_user(self, user):
        self.client.force_authenticate(user)

    def post(self, branch=None, **extra):
        values = {"title": "Choir practice", "facebook_text": "Come", "whatsapp_text": "Come", **extra}
        return SocialPost.objects.create(branch=self.alpha if branch is None else branch, **values)

    def approved(self, **extra):
        return self.post(**{"status": "approved", "approved_by_name": "Mary Banda", "approved_at": timezone.now(), **extra})

    def act(self, name, pk, data=None, scope="alpha"):
        return self.client.post(posts_url(scope, name, pk), data or {}, format="json")

    def history(self):
        return list(StaffChange.objects.filter(section="social").order_by("pk").values_list("action", "username"))


class MadeByThemselvesTests(PostsTestCase):
    def test_a_new_notice_makes_a_draft_with_words_for_each_platform(self):
        response = self.client.post(reverse("staff-announcements-list", args=["alpha"]), {
            "title": "Harvest Sunday", "body": "Bring your harvest gifts.\n\nLunch after the service.",
            "starts_on": timezone.localdate().isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        post = SocialPost.objects.get()
        self.assertEqual((post.branch, post.source_kind, post.source_id), (self.alpha, "notice", response.data["id"]))
        self.assertEqual(post.status, "draft")
        self.assertEqual(post.title, "Harvest Sunday")
        self.assertEqual(post.link, "https://upcz.example/alpha#announcements")
        self.assertIn("Lunch after the service.", post.facebook_text)
        self.assertTrue(post.facebook_text.endswith("Alpha: https://upcz.example/alpha#announcements"))
        self.assertTrue(post.whatsapp_text.startswith("*Harvest Sunday*"))
        self.assertEqual(post.written_by_name, "Peter Mwale")

    def test_a_new_event_says_when_and_where(self):
        response = self.client.post(reverse("staff-activities-list", args=["alpha"]), {
            "title": "Youth camp", "date": "2026-12-19", "start_time": "14:00", "end_time": "16:30",
            "details": "Games and Bible study.", "location": "Church hall",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        post = SocialPost.objects.get(source_kind="event")
        self.assertIn("Saturday 19 December, 14:00 to 16:30\nChurch hall", post.facebook_text)
        self.assertIn("All are welcome. https://upcz.example/alpha/projects-and-events", post.facebook_text)
        self.assertTrue(post.whatsapp_text.startswith("*Youth camp*\nSaturday 19 December"))

    def test_a_new_sermon_is_news_only_for_a_week(self):
        url = reverse("staff-sermons-list", args=["alpha"])
        fresh = self.client.post(url, {"video": "https://youtu.be/Gsh3pHerd01", "title": "The good shepherd",
                                       "reference_verse": "John 10:11", "preached_at": timezone.now().isoformat()}, format="json")
        self.assertEqual(fresh.status_code, 201, fresh.data)
        old = self.client.post(url, {"video": "https://youtu.be/Old0Sermon1", "title": "Old",
                                     "preached_at": (timezone.now() - timedelta(days=30)).isoformat()}, format="json")
        self.assertEqual(old.status_code, 201, old.data)
        post = SocialPost.objects.get()
        self.assertEqual(post.source_id, fresh.data["id"])
        self.assertEqual(post.link, "https://upcz.example/alpha/sermons/Gsh3pHerd01")
        self.assertIn("New sermon: The good shepherd", post.facebook_text)
        self.assertIn("John 10:11", post.whatsapp_text)

    def test_hidden_and_live_sermons_get_no_post(self):
        hidden = Sermon.objects.create(branch=self.alpha, title="H", video_id="hhhhhhhhhhh", preached_at=timezone.now(), is_hidden=True)
        live = Sermon.objects.create(branch=self.alpha, title="L", video_id="lllllllllll", preached_at=timezone.now(), is_live=True)
        self.assertIsNone(social_posts.post_for_sermon(hidden))
        self.assertIsNone(social_posts.post_for_sermon(live))
        self.assertFalse(SocialPost.objects.exists())

    def test_publishing_a_daily_message_makes_one_post(self):
        message = DailyMessage.objects.create(
            minister=self.rev, title="Waiting with hope", message="Advent teaches us to wait.",
            reference_verse="Isaiah 40:31", verse_text="They that wait upon the Lord shall renew their strength.",
            date=timezone.localdate(),
        )
        url = reverse("staff-messages-detail", args=["alpha", message.pk])
        self.assertEqual(self.client.patch(url, {"title": "Waiting with hope"}, format="json").status_code, 200)
        self.assertFalse(SocialPost.objects.exists(), "a draft message has no post")
        self.assertEqual(self.client.patch(url, {"status": "published"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(url, {"title": "Waiting, with hope"}, format="json").status_code, 200)
        post = SocialPost.objects.get()
        self.assertEqual(post.source_kind, "message")
        self.assertIn("\u201cThey that wait upon the Lord shall renew their strength.\u201d Isaiah 40:31", post.facebook_text)
        self.assertIn("Rev. Mary Banda, Alpha.", post.facebook_text)
        self.assertIn("Read it all: https://upcz.example/alpha", post.whatsapp_text)

    def test_going_live_makes_a_post_with_the_youtube_link(self):
        broadcast = LiveBroadcast.objects.create(branch=self.alpha, broadcast_id="abcdefghijk", stream_id="s", title="Carols")
        post = social_posts.post_for_live(broadcast, self.minister)
        self.assertEqual(post.link, "https://www.youtube.com/watch?v=abcdefghijk")
        self.assertIn("We are live now: Carols", post.facebook_text)
        self.assertTrue(post.whatsapp_text.startswith("*Live now:* Carols"))

    def test_one_post_per_item_however_often_it_is_saved(self):
        notice = Announcement.objects.create(branch=self.alpha, title="N", body="B", starts_on=date(2026, 12, 1))
        self.assertIsNotNone(social_posts.post_for_notice(notice))
        self.assertIsNone(social_posts.post_for_notice(notice))
        self.assertEqual(SocialPost.objects.count(), 1)

    def test_a_failure_never_stops_the_item_being_published(self):
        notice = Announcement.objects.create(branch=self.alpha, title="N", body="B", starts_on=date(2026, 12, 1))
        with self.assertLogs("church_erp.content.social_posts", level="ERROR"):
            original = social_posts.words_for_notice
            social_posts.words_for_notice = lambda item: 1 / 0
            try:
                self.assertIsNone(social_posts.post_for_notice(notice))
            finally:
                social_posts.words_for_notice = original

    def test_deleting_the_item_deletes_its_draft_but_not_an_approved_post(self):
        a = Announcement.objects.create(branch=self.alpha, title="A", body="B", starts_on=date(2026, 12, 1))
        b = Announcement.objects.create(branch=self.alpha, title="B", body="B", starts_on=date(2026, 12, 1))
        social_posts.post_for_notice(a)
        social_posts.post_for_notice(b)
        SocialPost.objects.filter(source_id=b.pk).update(status="approved")
        for notice in (a, b):
            self.assertEqual(self.client.delete(reverse("staff-announcements-detail", args=["alpha", notice.pk])).status_code, 204)
        self.assertEqual(list(SocialPost.objects.values_list("title", flat=True)), ["B"])

    @override_settings(YOUTUBE_API_KEY="test-key")
    def test_the_youtube_sync_makes_posts_for_new_videos_and_finished_live_services(self):
        from church_erp.content.youtube_sync import sync_branch

        from .test_youtube_sync import CHANNEL, FakeYouTube, video

        self.alpha.youtube_channel_id = CHANNEL
        self.alpha.save()
        today = timezone.now().strftime("%Y-%m-%dT08:00:00Z")
        sync_branch(self.alpha, client=FakeYouTube([
            video("newvideo001", "New upload", published=today),
            video("livevideo01", "Sunday service", state="live", duration="P0D", published=today),
        ]).client())
        self.assertEqual(list(SocialPost.objects.values_list("title", flat=True)), ["New upload"], "no post while it is live")
        sync_branch(self.alpha, client=FakeYouTube([
            video("newvideo001", "New upload", published=today),
            video("livevideo01", "Sunday service", published=today),
        ]).client())
        self.assertEqual(sorted(SocialPost.objects.values_list("title", flat=True)), ["New upload", "Sunday service"])
        self.assertEqual(SocialPost.objects.get(title="Sunday service").written_by_name, "")


class PictureTests(PostsTestCase):
    def test_the_picture_is_the_events_photo_then_the_branch_banner(self):
        event = Activity.objects.create(branch=self.alpha, title="E", date=date(2026, 12, 1), start_time=time(9),
                                        end_time=time(10), details="d", location="Hall")
        post = social_posts.post_for_event(event)
        self.assertEqual(social_posts.picture_for(post), ("", ""))
        self.alpha.hero_image = "branch_hero/alpha.webp"
        self.alpha.save()
        post.refresh_from_db()
        self.assertEqual(social_posts.picture_for(post), ("/media/branch_hero/alpha.webp", "banner"))
        ActivityPhoto.objects.create(activity=event, image="item_photos/e.webp")
        self.assertEqual(social_posts.picture_for(post), ("/media/item_photos/e.webp", "item"))

    def test_a_sermons_picture_is_its_youtube_thumbnail(self):
        sermon = Sermon.objects.create(branch=self.alpha, title="S", video_id="Gsh3pHerd01", preached_at=timezone.now())
        post = social_posts.post_for_sermon(sermon)
        self.assertEqual(social_posts.picture_for(post), ("https://i.ytimg.com/vi/Gsh3pHerd01/hqdefault.jpg", "item"))

    def test_uploading_a_picture_replaces_it_and_removing_goes_back(self):
        post = self.post()
        response = self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["picture_from"], "upload")
        self.assertTrue(response.data["picture"].endswith(".webp"))
        first = SocialPost.objects.get(pk=post.pk).image
        response = self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(os.path.exists(os.path.join(MEDIA, first)), "the old upload is deleted")
        response = self.client.delete(posts_url("alpha", "picture", post.pk))
        self.assertEqual(response.data["picture_from"], "")
        self.assertEqual(SocialPost.objects.get(pk=post.pk).image, "")

    def test_a_file_that_isnt_a_picture_is_refused(self):
        post = self.post()
        bad = SimpleUploadedFile("x.jpg", b"not a picture", content_type="image/jpeg")
        response = self.client.post(posts_url("alpha", "picture", post.pk), {"image": bad}, format="multipart")
        self.assertEqual(response.status_code, 400)
        self.assertIn("image", response.data)

    def test_the_picture_downloads_as_a_file_named_after_the_post(self):
        post = self.post(title="Harvest Sunday!")
        self.assertEqual(self.client.get(posts_url("alpha", "picture-file", post.pk)).status_code, 404, "no picture yet")
        self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()}, format="multipart")
        response = self.client.get(posts_url("alpha", "picture-file", post.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "image/webp")
        self.assertEqual(response["Content-Disposition"], 'attachment; filename="harvest-sunday.webp"')
        self.assertTrue(response.content.startswith(b"RIFF"))

    def test_a_sermons_thumbnail_is_fetched_from_youtube_for_the_download(self):
        import httpx

        sermon = Sermon.objects.create(branch=self.alpha, title="S", video_id="Gsh3pHerd01", preached_at=timezone.now())
        post = social_posts.post_for_sermon(sermon)
        asked = []

        def youtube(request):
            asked.append(str(request.url))
            return httpx.Response(200, content=b"\xff\xd8jpeg")

        with mock.patch.object(social_posts.httpx, "Client", return_value=httpx.Client(transport=httpx.MockTransport(youtube))):
            response = self.client.get(posts_url("alpha", "picture-file", post.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(asked, ["https://i.ytimg.com/vi/Gsh3pHerd01/hqdefault.jpg"])
        self.assertEqual(response["Content-Type"], "image/jpeg")
        with mock.patch.object(social_posts.httpx, "Client", return_value=httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(404)))):
            self.assertEqual(self.client.get(posts_url("alpha", "picture-file", post.pk)).status_code, 404)


class WhoMayTests(PostsTestCase):
    def test_writers_list_their_branchs_posts(self):
        self.post(title="Ours")
        self.post(branch=self.beta, title="Theirs")
        for user in (self.editor, self.minister, self.media, self.superuser):
            with self.subTest(user=user.username):
                self.as_user(user)
                response = self.client.get(posts_url())
                self.assertEqual(response.status_code, 200)
                self.assertEqual([row["title"] for row in response.data["results"]], ["Ours"])

    def test_elders_not_on_the_media_team_finance_and_other_branches_are_refused(self):
        post = self.post()
        for user in (self.elder, self.finance, self.other_minister, self.national):
            with self.subTest(user=user.username):
                self.as_user(user)
                self.assertEqual(self.client.get(posts_url()).status_code, 403)
                self.assertEqual(self.client.post(posts_url(), {"title": "x", "facebook_text": "x"}, format="json").status_code, 403)
                self.assertEqual(self.act("approve", post.pk).status_code, 403)

    def test_another_branchs_post_cant_be_reached_through_your_own(self):
        theirs = self.post(branch=self.beta)
        self.assertEqual(self.client.get(posts_url("alpha", "detail", theirs.pk)).status_code, 404)
        self.assertEqual(self.act("submit", theirs.pk).status_code, 404)

    def test_national_posts_are_for_national_staff(self):
        self.as_user(self.national)
        response = self.client.post(posts_url("national"), {"title": "Synod", "facebook_text": "The synod meets."}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIsNone(response.data["branch"])
        self.assertFalse(response.data["may_approve"])
        self.assertEqual(self.act("submit", response.data["id"], scope="national").data["status"], "waiting")
        self.assertEqual(self.act("approve", response.data["id"], scope="national").status_code, 403)
        self.as_user(self.superuser)
        self.assertEqual(self.act("approve", response.data["id"], scope="national").data["status"], "approved")
        self.as_user(self.minister)
        self.assertEqual(self.client.get(posts_url("national")).status_code, 403)


class ApprovalTests(PostsTestCase):
    def test_writing_from_nothing_then_the_minister_approves(self):
        response = self.client.post(posts_url(), {
            "title": "Thank you", "facebook_text": "Thank you all.", "whatsapp_text": "Thank you all.",
            "link": "https://upcz.example/alpha",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        pk = response.data["id"]
        self.assertEqual((response.data["status"], response.data["stage"], response.data["source"]), ("draft", "draft", "Written here"))
        self.assertFalse(response.data["may_approve"])
        self.assertEqual(self.act("approve", pk).status_code, 403, "a content editor can't approve")
        self.assertEqual(self.act("submit", pk).data["stage"], "waiting")
        self.as_user(self.minister)
        answer = self.act("approve", pk).data
        self.assertEqual((answer["stage"], answer["approved_by_name"]), ("approved", "Mary Banda"))
        self.assertEqual(self.history(), [("added", "editor"), ("sent for approval", "editor"), ("approved", "minister")])

    def test_a_ministers_own_post_needs_no_second_approval(self):
        self.as_user(self.minister)
        pk = self.client.post(posts_url(), {"title": "Mine", "facebook_text": "x"}, format="json").data["id"]
        self.assertEqual(self.act("submit", pk).data["status"], "approved")

    def test_the_media_team_writes_but_doesnt_approve(self):
        self.as_user(self.media)
        pk = self.client.post(posts_url(), {"title": "Live", "whatsapp_text": "x"}, format="json").data["id"]
        self.assertEqual(self.act("submit", pk).data["status"], "waiting")
        self.assertEqual(self.act("approve", pk).status_code, 403)

    def test_sending_back_needs_a_note_and_shows_it(self):
        post = self.post(status="waiting")
        self.as_user(self.minister)
        self.assertEqual(self.act("send-back", post.pk, {"note": "  "}).status_code, 400)
        answer = self.act("send-back", post.pk, {"note": "Please add the time."}).data
        self.assertEqual((answer["status"], answer["stage"], answer["review_note"]), ("draft", "sent_back", "Please add the time."))
        self.as_user(self.editor)
        answer = self.act("submit", post.pk).data
        self.assertEqual((answer["stage"], answer["review_note"]), ("waiting", ""))

    def test_changing_an_approved_post_sends_it_back_for_approval(self):
        post = self.approved()
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"whatsapp_text": "Come at 9."}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual((response.data["status"], response.data["approved_by_name"]), ("waiting", ""))
        self.assertIn(("changed", "editor"), self.history())
        self.assertEqual(StaffChange.objects.get(action="changed").changes, ["approval", "whatsapp_text"])

    def test_planning_an_approved_post_keeps_it_approved(self):
        post = self.approved()
        when = timezone.now() + timedelta(days=1)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"planned_for": when.isoformat()}, format="json")
        self.assertEqual((response.data["status"], response.data["stage"], response.data["planned_by_name"]),
                         ("approved", "planned", "Peter Mwale"))

    def test_the_phone_reminds_only_the_person_who_planned_it(self):
        soon, later = timezone.now() + timedelta(hours=2), timezone.now() + timedelta(days=2)
        mine = self.approved(title="Mine", planned_for=later, planned_by=self.editor)
        first = self.post(title="Mine too, a draft", planned_for=soon, planned_by=self.editor)
        self.approved(title="The minister's", planned_for=soon, planned_by=self.minister)
        self.approved(title="Gone out", planned_for=soon, planned_by=self.editor, posted_whatsapp_at=timezone.now())
        self.approved(title="Passed", planned_for=timezone.now() - timedelta(hours=1), planned_by=self.editor)
        answer = self.client.get(posts_url("alpha", "reminders"))
        self.assertEqual([row["id"] for row in answer.data], [first.pk, mine.pk])
        self.assertTrue(all(row["planned_by_me"] for row in answer.data))
        self.as_user(self.minister)
        detail = self.client.get(posts_url("alpha", "detail", mine.pk)).data
        self.assertFalse(detail["planned_by_me"])

    def test_the_minister_changing_an_approved_post_keeps_it_approved(self):
        post = self.approved(approved_by_name="Someone")
        self.as_user(self.minister)
        response = self.client.patch(posts_url("alpha", "detail", post.pk), {"title": "Choir practice at 9"}, format="json")
        self.assertEqual((response.data["status"], response.data["approved_by_name"]), ("approved", "Mary Banda"))

    def test_a_new_picture_on_an_approved_post_needs_approving_again(self):
        post = self.approved()
        response = self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()}, format="multipart")
        self.assertEqual(response.data["status"], "waiting")


class CheckingTests(PostsTestCase):
    def test_a_post_needs_a_name_and_some_words(self):
        response = self.client.post(posts_url(), {"title": "  ", "facebook_text": "", "whatsapp_text": ""}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.data)
        response = self.client.post(posts_url(), {"title": "T", "facebook_text": " ", "whatsapp_text": ""}, format="json")
        self.assertEqual(response.data["facebook_text"], ["Please write the words for Facebook, WhatsApp or both."])

    def test_links_must_be_whole_web_addresses(self):
        for link in ("https://upcz.example/alpha", "http://localhost:3000/alpha"):
            response = self.client.post(posts_url(), {"title": "T", "facebook_text": "x", "link": link}, format="json")
            self.assertEqual(response.status_code, 201, response.data)
        for link in ("javascript:alert(1)", "ftp://upcz.example", "upcz.example/alpha", "/alpha", "https://a b", "https://"):
            with self.subTest(link=link):
                response = self.client.post(posts_url(), {"title": "T", "facebook_text": "x", "link": link}, format="json")
                self.assertEqual(response.status_code, 400)

    def test_a_time_that_has_passed_is_refused(self):
        response = self.client.post(posts_url(), {"title": "T", "facebook_text": "x",
                                                  "planned_for": (timezone.now() - timedelta(hours=2)).isoformat()}, format="json")
        self.assertEqual(response.data["planned_for"], ["Please choose a time that hasn't passed."])

    def test_lengths_are_limited(self):
        response = self.client.post(posts_url(), {"title": "T", "facebook_text": "x" * 5001}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.post(posts_url(), {"title": "T", "whatsapp_text": "x" * 2001}, format="json")
        self.assertEqual(response.status_code, 400)


class GoingOutTests(PostsTestCase):
    def test_only_an_approved_post_can_be_marked_as_gone_out(self):
        post = self.post(status="waiting")
        self.assertEqual(self.act("posted", post.pk, {"platform": "whatsapp"}).status_code, 409)

    def test_marking_where_it_went(self):
        post = self.approved()
        self.assertEqual(self.act("posted", post.pk, {"platform": "telegram"}).status_code, 400)
        answer = self.act("posted", post.pk, {"platform": "whatsapp"}).data
        self.assertEqual((answer["stage"], answer["posted_whatsapp_by_name"]), ("posted", "Peter Mwale"))
        self.assertIsNotNone(answer["posted_whatsapp_at"])
        answer = self.act("posted", post.pk, {"platform": "facebook"}).data
        self.assertIsNotNone(answer["posted_facebook_at"])
        answer = self.act("posted", post.pk, {"platform": "whatsapp", "done": False}).data
        self.assertIsNone(answer["posted_whatsapp_at"])
        self.assertEqual([a for a, _ in self.history()], ["posted on WhatsApp", "posted on Facebook", "not posted on WhatsApp"])

    def test_a_post_that_has_gone_out_cant_be_changed_or_deleted(self):
        post = self.approved(posted_facebook_at=timezone.now())
        self.assertEqual(self.client.patch(posts_url("alpha", "detail", post.pk), {"title": "x"}, format="json").status_code, 409)
        self.assertEqual(self.client.delete(posts_url("alpha", "detail", post.pk)).status_code, 409)
        self.assertEqual(self.client.post(posts_url("alpha", "picture", post.pk), {"image": jpeg()}, format="multipart").status_code, 409)
        self.as_user(self.minister)
        self.assertEqual(self.act("send-back", post.pk, {"note": "x"}).status_code, 409)

    def test_deleting_a_draft(self):
        post = self.post()
        self.assertEqual(self.client.delete(posts_url("alpha", "detail", post.pk)).status_code, 204)
        self.assertFalse(SocialPost.objects.exists())
        self.assertEqual(self.history(), [("deleted", "editor")])

    def test_a_planned_post_whose_day_has_passed_is_missed(self):
        yesterday = timezone.now() - timedelta(days=1)
        missed = self.approved(planned_for=yesterday)
        self.assertEqual(social_posts.stage_of(missed), "missed")
        self.assertEqual(social_posts.stage_of(self.approved(planned_for=yesterday, posted_whatsapp_at=timezone.now())), "posted")


class ListsTests(PostsTestCase):
    def test_the_tabs(self):
        self.post(title="Draft")
        self.post(title="Waiting", status="waiting")
        self.approved(title="Later", planned_for=timezone.now() + timedelta(days=3))
        self.approved(title="Sooner", planned_for=timezone.now() + timedelta(days=1))
        self.approved(title="Out", posted_whatsapp_at=timezone.now())

        def titles(tab):
            return [row["title"] for row in self.client.get(posts_url(), {"tab": tab}).data["results"]]

        self.assertEqual(titles("drafts"), ["Draft"])
        self.assertEqual(titles("waiting"), ["Waiting"])
        self.assertEqual(titles("approved"), ["Sooner", "Later"])
        self.assertEqual(titles("posted"), ["Out"])

    def test_the_summary(self):
        self.post(review_note="Fix it")
        self.post(status="waiting")
        self.approved(planned_for=timezone.now() - timedelta(days=2))
        counts = self.client.get(posts_url("alpha", "summary")).data
        self.assertEqual(counts, {"drafts": 1, "waiting": 1, "approved": 1, "posted": 0, "missed": 1, "sent_back": 1,
                                  "facebook_problems": 0})

    def test_the_calendar_has_the_months_posts_and_events(self):
        zone = timezone.get_current_timezone()
        self.approved(title="In December", planned_for=timezone.make_aware(datetime(2026, 12, 20, 8, 0), zone))
        self.approved(title="First of January, local time", planned_for=timezone.make_aware(datetime(2027, 1, 1, 0, 30), zone))
        Activity.objects.create(branch=self.alpha, title="Carols", date=date(2026, 12, 24), start_time=time(18),
                                end_time=time(20), details="d", location="Hall")
        Activity.objects.create(branch=self.beta, title="Not ours", date=date(2026, 12, 24), start_time=time(18),
                                end_time=time(20), details="d", location="Hall")
        data = self.client.get(posts_url("alpha", "calendar"), {"month": "2026-12"}).data
        self.assertEqual(data["month"], "2026-12")
        self.assertEqual([p["title"] for p in data["posts"]], ["In December"])
        self.assertEqual(data["events"], [{"id": data["events"][0]["id"], "title": "Carols", "date": "2026-12-24", "start_time": "18:00"}])
        self.assertEqual(self.client.get(posts_url("alpha", "calendar"), {"month": "nonsense"}).status_code, 200)


class BranchLinksTests(PostsTestCase):
    def details(self, **data):
        self.as_user(self.minister)
        return self.client.patch(reverse("staff-branch-details", args=["alpha"]), data, format="json")

    def test_a_branch_records_its_facebook_page_and_whatsapp_channel(self):
        response = self.details(facebook_url=" https://www.facebook.com/upczalpha ",
                                whatsapp_url="https://whatsapp.com/channel/0029VaAbCdEf")
        self.assertEqual(response.status_code, 200, response.data)
        self.alpha.refresh_from_db()
        self.assertEqual(self.alpha.facebook_url, "https://www.facebook.com/upczalpha")
        public = self.client.get(reverse("branch-detail", args=["alpha"])).data
        self.assertEqual(public["whatsapp_url"], "https://whatsapp.com/channel/0029VaAbCdEf")
        self.assertIn(("changed", "minister"), list(StaffChange.objects.filter(section="details").values_list("action", "username")))
        self.assertEqual(self.details(whatsapp_url="https://chat.whatsapp.com/AbCdEf123").status_code, 200)
        self.assertEqual(self.details(facebook_url="", whatsapp_url="").status_code, 200)

    def test_only_real_facebook_and_whatsapp_addresses(self):
        for field, value in (
            ("facebook_url", "https://evil.example/facebook.com"),
            ("facebook_url", "http://www.facebook.com/upcz"),
            ("facebook_url", "https://www.facebook.com/"),
            ("facebook_url", "javascript:alert(1)"),
            ("facebook_url", "https://www.facebook.com.evil.example/upcz"),
            ("whatsapp_url", "https://whatsapp.com/upcz"),
            ("whatsapp_url", "https://wa.me/260977000000"),
        ):
            with self.subTest(value=value):
                response = self.details(**{field: value})
                self.assertEqual(response.status_code, 400, value)
                self.assertIn(field, response.data)

    def test_the_national_church_records_its_links_on_the_contact_page(self):
        self.as_user(self.superuser)
        url = reverse("page-content-page", args=["national", "contact"])
        response = self.client.put(url, {"fields": {"facebook_url": "https://www.facebook.com/upcz",
                                                    "youtube_url": "https://www.youtube.com/@upcz"}}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        response = self.client.put(url, {"fields": {"whatsapp_url": "https://example.com/channel/x"}}, format="json")
        self.assertEqual(response.status_code, 400)


class MenuTests(PostsTestCase):
    def test_the_dashboard_is_told_whose_posts_each_person_looks_after(self):
        for user, scope in ((self.editor, "alpha"), (self.minister, "alpha"), (self.media, "alpha"), (self.elder, None),
                            (self.finance, None), (self.national, "national"), (self.superuser, "all")):
            with self.subTest(user=user.username):
                self.as_user(user)
                self.assertEqual(self.client.get(reverse("auth-me")).data["posts"], scope)
