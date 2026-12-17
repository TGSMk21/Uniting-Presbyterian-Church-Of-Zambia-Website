"""Looking up a video's details before adding it as a sermon (T29)."""
from unittest import mock

import httpx
from django.test import override_settings
from django.urls import reverse

from church_erp.content.models import Sermon
from church_erp.content.youtube_lookup import look_up

from .test_staff_content import VIDEO, StaffContentTestCase, staff


def video(video_id=VIDEO, **snippet):
    return {
        "id": video_id,
        "snippet": {
            "title": "Sunday service: the good shepherd",
            "description": "John 10",
            "publishedAt": "2026-12-13T12:30:00Z",
            "channelTitle": "UPCZ Alpha",
            "liveBroadcastContent": "none",
            "thumbnails": {
                "high": {"url": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"},
                "maxres": {"url": f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg"},
            },
            **snippet,
        },
        "contentDetails": {"duration": "PT1H32M"},
    }


class FakeYouTube:
    def __init__(self, items=None, status=200, timeout=False):
        self.items = items or []
        self.status = status
        self.timeout = timeout
        self.requests = []

    def handler(self, request):
        self.requests.append(request)
        if self.timeout:
            raise httpx.ReadTimeout("timed out", request=request)
        if self.status != 200:
            return httpx.Response(self.status, json={"error": {"message": "boom"}})
        wanted = request.url.params["id"]
        return httpx.Response(200, json={"items": [v for v in self.items if v["id"] == wanted]})

    def client(self):
        return httpx.Client(transport=httpx.MockTransport(self.handler))


def lookup_url(scope="alpha"):
    return reverse("staff-sermons-youtube", args=[scope])


@override_settings(YOUTUBE_API_KEY="test-key")
class LookUpTests(StaffContentTestCase):
    def ask(self, youtube, link=f"https://youtu.be/{VIDEO}", scope="alpha"):
        with mock.patch("church_erp.content.youtube_lookup.httpx.Client", return_value=youtube.client()):
            return self.client.get(lookup_url(scope), {"video": link})

    def test_gives_title_date_picture_and_length(self):
        youtube = FakeYouTube([video()])
        response = self.ask(youtube)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["state"], "found")
        self.assertEqual(response.data["video_id"], VIDEO)
        self.assertEqual(response.data["title"], "Sunday service: the good shepherd")
        self.assertEqual(response.data["description"], "John 10")
        self.assertEqual(response.data["preached_at"], "2026-12-13T12:30:00+00:00")
        self.assertEqual(response.data["thumbnail"], f"https://i.ytimg.com/vi/{VIDEO}/maxresdefault.jpg")
        self.assertEqual(response.data["duration"], "PT1H32M")
        self.assertEqual(response.data["live"], "none")
        # One call, for this video only, with the server's key.
        self.assertEqual(len(youtube.requests), 1)
        self.assertEqual(youtube.requests[0].url.params["id"], VIDEO)
        self.assertEqual(youtube.requests[0].url.params["key"], "test-key")

    def test_adds_nothing(self):
        before = Sermon.objects.count()
        self.ask(FakeYouTube([video()]))
        self.assertEqual(Sermon.objects.count(), before)

    def test_a_live_service_is_dated_when_it_started(self):
        item = video(liveBroadcastContent="none")
        item["liveStreamingDetails"] = {
            "scheduledStartTime": "2026-12-13T07:00:00Z", "actualStartTime": "2026-12-13T07:04:00Z",
        }
        response = self.ask(FakeYouTube([item]))
        self.assertEqual(response.data["preached_at"], "2026-12-13T07:04:00+00:00")

    def test_takes_every_kind_of_link(self):
        for link in (VIDEO, f"https://www.youtube.com/watch?v={VIDEO}&t=30", f"youtube.com/live/{VIDEO}",
                     f"https://m.youtube.com/shorts/{VIDEO}"):
            with self.subTest(link=link):
                response = self.ask(FakeYouTube([video()]), link=link)
                self.assertEqual(response.data["video_id"], VIDEO)

    def test_refuses_a_link_that_is_not_youtube(self):
        youtube = FakeYouTube([video()])
        response = self.ask(youtube, link="https://vimeo.com/123")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["video"], ["Please paste the link to a YouTube video."])
        self.assertEqual(youtube.requests, [])

    def test_says_when_the_video_is_already_a_sermon(self):
        youtube = FakeYouTube([video("aaaaaaaaaaa")])
        response = self.ask(youtube, link="aaaaaaaaaaa")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["video"], ["This video is already in your sermons."])
        self.assertEqual(response.data["sermon"], self.sermon_a.pk)
        self.assertEqual(youtube.requests, [])

    def test_another_branchs_video_is_not_a_clash(self):
        response = self.ask(FakeYouTube([video("bbbbbbbbbbb")]), link="bbbbbbbbbbb")
        self.assertEqual(response.data["state"], "found")

    def test_a_private_or_missing_video_is_not_found(self):
        response = self.ask(FakeYouTube([]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"video_id": VIDEO, "state": "not_found"})

    def test_youtube_trouble_is_unavailable_and_keeps_the_key_out_of_logs(self):
        for youtube in (FakeYouTube(status=403), FakeYouTube(status=500), FakeYouTube(timeout=True)):
            with self.subTest(status=youtube.status), self.assertLogs("church_erp.content.youtube_lookup") as logs:
                response = self.ask(youtube)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data, {"video_id": VIDEO, "state": "unavailable"})
                self.assertNotIn("test-key", "\n".join(logs.output))

    @override_settings(YOUTUBE_API_KEY="")
    def test_no_key_is_unavailable_without_calling_youtube(self):
        youtube = FakeYouTube([video()])
        response = self.ask(youtube)
        self.assertEqual(response.data["state"], "unavailable")
        self.assertEqual(youtube.requests, [])

    def test_only_staff_who_can_edit_the_branch(self):
        youtube = FakeYouTube([video()])
        self.assertEqual(self.ask(youtube, scope="beta").status_code, 403)
        self.client.force_authenticate(staff("treasurer_a", self.alpha, role="treasurer"))
        self.assertEqual(self.ask(youtube).status_code, 403)
        self.client.force_authenticate(None)
        self.assertIn(self.ask(youtube).status_code, (401, 403))
        self.assertEqual(youtube.requests, [])

    def test_picture_falls_back_to_youtubes_standard_address(self):
        item = video()
        item["snippet"]["thumbnails"] = {}
        self.assertEqual(look_up(VIDEO, client=FakeYouTube([item]).client()).details["thumbnail"],
                         f"https://i.ytimg.com/vi/{VIDEO}/hqdefault.jpg")
