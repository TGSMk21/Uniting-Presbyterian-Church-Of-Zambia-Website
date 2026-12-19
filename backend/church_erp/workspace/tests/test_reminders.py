"""Reminders on the phone for the workspace (T40): the evening before a meeting, and work due."""
from datetime import date, datetime, time, timedelta
from unittest import mock

from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from church_erp.accounts.models import AppSession
from church_erp.content.models import PushDevice, PushMessage
from church_erp.content.tests.test_youtube_live import app_token_for
from church_erp.workspace.models import Deliverable, Meeting, MeetingAttendee, ReminderSent
from church_erp.workspace.reminders import send_reminders, work_text

from .helpers import build_synod

ZONE = timezone.get_current_timezone()
DAY = date(2027, 3, 10)  # a Wednesday


def at(day, hour, minute=0):
    return datetime.combine(day, time(hour, minute), ZONE)


class ReminderTests(TestCase):
    def setUp(self):
        build_synod(self)
        self.when = at(DAY + timedelta(days=1), 10)  # tomorrow at 10:00
        self.meeting = Meeting.objects.create(title="Session meeting", level="branch", branch=self.a1,
                                              starts_at=self.when, venue="Church hall", organiser=self.minister)
        for person in (self.minister, self.elder):
            MeetingAttendee.objects.create(meeting=self.meeting, person=person)

    def phone(self, user, token=None):
        app_token_for(user)
        session = AppSession.objects.filter(user=user).latest("pk")
        session.expires_at = at(DAY + timedelta(days=30), 0)  # the test days are in the future
        session.save(update_fields=["expires_at"])
        return PushDevice.objects.create(token=token or f"token-{user.pk}", session=session, last_seen_at=at(DAY, 6))

    def run_at(self, moment):
        with mock.patch("django.utils.timezone.now", return_value=moment):
            return send_reminders()

    def messages(self, person=None):
        rows = PushMessage.objects.filter(kind="staff").order_by("pk")
        return list(rows.filter(person=person) if person else rows)

    # --- The evening before a meeting ---------------------------------------------------

    def test_the_evening_before_everyone_on_a_phone_is_reminded_once(self):
        self.phone(self.minister)
        self.phone(self.elder)
        self.assertEqual(self.run_at(at(DAY, 17, 5))["meetings"], 2)
        self.assertEqual(self.run_at(at(DAY, 17, 15))["meetings"], 0, "once only")
        message = self.messages(self.elder)[0]
        self.assertEqual(message.title, "Tomorrow: Session meeting")
        self.assertEqual(message.body, "10:00, Church hall, A1")
        self.assertEqual(message.data, {"open": "dashboard", "link": f"/dashboard/meetings/{self.meeting.pk}"})

    def test_not_before_17_00_nor_from_21_00(self):
        self.phone(self.elder)
        self.assertEqual(self.run_at(at(DAY, 16, 55))["meetings"], 0)
        self.assertEqual(self.run_at(at(DAY, 21, 0))["meetings"], 0)
        self.assertEqual(self.run_at(at(DAY + timedelta(days=1), 7))["meetings"], 0, "not on the day itself")
        self.assertEqual(self.messages(), [])

    def test_apologies_cancelled_meetings_and_other_days_get_nothing(self):
        self.phone(self.elder)
        self.phone(self.minister)
        MeetingAttendee.objects.filter(person=self.elder).update(response=MeetingAttendee.APOLOGIES)
        later = Meeting.objects.create(title="Later", level="branch", branch=self.a1, organiser=self.minister,
                                       starts_at=at(DAY + timedelta(days=2), 10))
        MeetingAttendee.objects.create(meeting=later, person=self.minister)
        self.assertEqual(self.run_at(at(DAY, 18))["meetings"], 1, "only the minister, for tomorrow's meeting")
        self.meeting.status = Meeting.CANCELLED
        self.meeting.save()
        ReminderSent.objects.all().delete()
        self.assertEqual(self.run_at(at(DAY, 18, 30))["meetings"], 0)

    def test_someone_who_signs_in_later_that_evening_still_gets_it(self):
        self.assertEqual(self.run_at(at(DAY, 17, 5))["meetings"], 0)
        self.assertFalse(ReminderSent.objects.exists(), "nothing is noted for someone not on a phone")
        self.phone(self.elder)
        self.assertEqual(self.run_at(at(DAY, 19))["meetings"], 1)

    def test_an_online_meeting_says_so(self):
        self.meeting.venue, self.meeting.online_link = "", "https://meet.example.org/abc"
        self.meeting.save()
        self.phone(self.elder)
        self.run_at(at(DAY, 17, 30))
        self.assertEqual(self.messages(self.elder)[0].body, "10:00, Online, A1")

    def test_a_meeting_just_after_midnight_counts_as_tomorrow(self):
        self.meeting.starts_at = at(DAY + timedelta(days=1), 0, 30)
        self.meeting.save()
        self.phone(self.elder)
        self.assertEqual(self.run_at(at(DAY, 20, 59))["meetings"], 1)

    # --- Work due -----------------------------------------------------------------------

    def task(self, title, due, person=None, status=Deliverable.TO_DO, meeting=None):
        return Deliverable.objects.create(meeting=meeting or self.meeting, title=title, assignee=person or self.elder,
                                          due_on=due, status=status)

    def test_each_morning_one_message_says_what_is_due(self):
        self.phone(self.elder)
        self.task("Minutes", DAY + timedelta(days=1))
        self.task("Treasurer's report", DAY + timedelta(days=6))
        self.task("Old minutes", DAY - timedelta(days=2))
        self.task("Far off", DAY + timedelta(days=7))
        self.task("Done", DAY, status=Deliverable.ACCEPTED)
        self.task("Waiting", DAY, status=Deliverable.SUBMITTED)
        self.assertEqual(self.run_at(at(DAY, 7, 5))["work"], 1)
        self.assertEqual(self.run_at(at(DAY, 12))["work"], 0, "once a day")
        message = self.messages(self.elder)[0]
        self.assertEqual((message.title, message.body), ("Work to prepare", "2 things due this week, 1 overdue."))
        self.assertEqual(message.data, {"open": "dashboard", "link": "/dashboard/deliverables"})
        self.assertEqual(self.run_at(at(DAY + timedelta(days=1), 7, 5))["work"], 1, "and again the next morning")

    def test_work_reminders_keep_to_the_day(self):
        self.phone(self.elder)
        self.task("Minutes", DAY + timedelta(days=1))
        self.assertEqual(self.run_at(at(DAY, 6, 55))["work"], 0)
        self.assertEqual(self.run_at(at(DAY, 20, 0))["work"], 0)
        self.assertEqual([m.title for m in self.messages()], ["Tomorrow: Session meeting"], "only the evening reminder")

    def test_sent_back_work_counts_and_cancelled_meetings_do_not(self):
        self.phone(self.elder)
        self.task("Minutes", DAY + timedelta(days=2), status=Deliverable.CHANGES)
        cancelled = Meeting.objects.create(title="Off", level="branch", branch=self.a1, organiser=self.minister,
                                           starts_at=self.when, status=Meeting.CANCELLED)
        self.task("Gone", DAY, meeting=cancelled)
        self.run_at(at(DAY, 8))
        self.assertEqual(self.messages(self.elder)[0].body, "Minutes for Session meeting is due by Fri 12 Mar.")

    def test_people_without_the_app_get_nothing_and_nothing_is_noted(self):
        self.task("Minutes", DAY + timedelta(days=1))
        self.assertEqual(self.run_at(at(DAY, 8))["work"], 0)
        self.assertFalse(ReminderSent.objects.exists())

    def test_the_words_for_one_thing(self):
        row = self.task("Minutes", DAY)
        self.assertEqual(work_text([row], DAY), "Minutes for Session meeting is due today.")
        row.due_on = DAY - timedelta(days=1)
        self.assertEqual(work_text([row], DAY), "Minutes for Session meeting was due on Tue 9 Mar.")
        rows = [self.task("A", DAY + timedelta(days=1)), self.task("B", DAY + timedelta(days=2))]
        self.assertEqual(work_text(rows, DAY), "2 things due this week.")
        rows = [self.task("C", DAY - timedelta(days=1)), self.task("D", DAY - timedelta(days=3))]
        self.assertEqual(work_text(rows, DAY), "2 overdue.")

    # --- The regular call and the app's "who am I" --------------------------------------

    @override_settings(SYNC_TOKEN="test-token")
    def test_the_regular_call_runs_them(self):
        self.phone(self.elder)
        with mock.patch("church_erp.api.views.sync_youtube_sermons", return_value={}), \
                mock.patch("church_erp.api.views.check_facebook_posts", return_value={}), \
                mock.patch("church_erp.api.views.send_due", return_value={}), \
                mock.patch("django.utils.timezone.now", return_value=at(DAY, 18)):
            answer = APIClient().post(reverse("sync-youtube"), HTTP_X_SYNC_TOKEN="test-token")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json()["reminders"], {"meetings": 1, "work": 0})

    @override_settings(SYNC_TOKEN="test-token")
    def test_a_failure_in_the_reminders_does_not_stop_the_call(self):
        with mock.patch("church_erp.api.views.sync_youtube_sermons", return_value={}), \
                mock.patch("church_erp.api.views.check_facebook_posts", return_value={}), \
                mock.patch("church_erp.api.views.send_due", return_value={"sent": 0}), \
                mock.patch("church_erp.api.views.send_reminders", side_effect=RuntimeError("boom")), \
                self.assertLogs("church_erp.api.views", level="ERROR"):
            answer = APIClient().post(reverse("sync-youtube"), HTTP_X_SYNC_TOKEN="test-token")
        self.assertEqual(answer.status_code, 200)
        self.assertIn("error", answer.json()["reminders"])
        self.assertEqual(answer.json()["push"], {"sent": 0}, "the push sending still ran")

    def test_the_apps_who_am_i_says_who_uses_the_workspace(self):
        for user, expected in ((self.elder, True), (self.minister, True), (self.editor, False)):
            client = APIClient()
            client.credentials(HTTP_AUTHORIZATION=f"Bearer {app_token_for(user)}")
            answer = client.get(reverse("app-staff-me"))
            self.assertEqual(answer.status_code, 200, answer.content)
            self.assertIs(answer.json()["workspace"], expected, user.username)
