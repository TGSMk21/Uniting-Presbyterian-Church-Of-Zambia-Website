"""Push notifications for the day's message and verse, new events, and everything that needs a
staff member (docs/tasks/T35-push-notifications.md)."""
from datetime import time, timedelta
from unittest import mock

from django.urls import reverse
from rest_framework.test import APIClient

from church_erp.ai_messages.models import DailyMessage
from church_erp.content import push
from church_erp.content.models import Activity, PushDevice, PushMessage
from church_erp.workspace.notify import PUSH_TITLES, notify
from church_erp.workspace.models import Notification

from .test_push import TODAY, TOKEN_A, TOKEN_B, TOKEN_C, PushTestCase, at


class Members(PushTestCase):
    def setUp(self):
        super().setUp()
        self.phone(TOKEN_A, self.alpha, daily=True, events=True)
        self.phone(TOKEN_B, self.alpha, live=True, notices=True)  # Turned these two off.
        self.phone(TOKEN_C, self.beta, daily=True, events=True)

    def daily(self, day=TODAY, status="published", **extra):
        values = {"title": "Walking in the light", "message": "Words for today.", "reference_verse": "John 8:12",
                  "verse_text": "I am the light of the world.", **extra}
        return DailyMessage.objects.create(minister=self.rev, date=day, status=status, **values)

    def event(self, day=TODAY + timedelta(days=3), start=time(10, 0), **extra):
        values = {"title": "Youth camp", "end_time": time(12, 0), "details": "Games.", "location": "Main church", **extra}
        return Activity.objects.create(branch=self.alpha, date=day, start_time=start, **values)


class DailyTests(Members):
    def test_published_for_a_later_day_it_goes_at_six_that_morning_with_its_verse(self):
        daily = self.daily(day=TODAY + timedelta(days=1))
        message = PushMessage.objects.get(kind="daily")
        self.assertEqual(message.send_after, at(TODAY + timedelta(days=1), 6))
        self.assertEqual(message.title, "Today's message: Walking in the light")
        self.assertEqual(message.body, "I am the light of the world. (John 8:12)")
        self.assertEqual(self.send()["sent"], 0)
        self.send(at(TODAY + timedelta(days=1), 6, 1))
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])
        sent = self.firebase.sent[0]
        self.assertEqual(sent["data"], {"open": "message", "branch": "alpha", "id": str(daily.pk)})
        self.assertEqual(sent["android"]["notification"]["channel_id"], "daily")
        self.assertEqual(sent["android"]["priority"], "normal")

    def test_published_during_its_day_it_goes_at_once(self):
        self.daily()
        self.assertEqual(self.send()["reached"], 1)
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])

    def test_without_a_verse_the_message_itself_is_shown(self):
        self.daily(verse_text="", message="Be still and know.")
        self.assertEqual(PushMessage.objects.get(kind="daily").body, "Be still and know.")

    def test_a_draft_is_not_sent_to_members_until_it_is_published(self):
        daily = self.daily(status="pending_review")
        self.assertFalse(PushMessage.objects.filter(kind="daily").exists())
        daily.status = "published"
        daily.save()
        self.assertEqual(PushMessage.objects.filter(kind="daily").count(), 1)

    def test_one_a_day_per_branch_and_a_change_before_it_goes_is_sent(self):
        daily = self.daily(day=TODAY + timedelta(days=1))
        daily.title = "Walking in the light of Christ"
        daily.save()
        self.assertEqual(PushMessage.objects.get(kind="daily").title, "Today's message: Walking in the light of Christ")
        self.assertEqual(PushMessage.objects.filter(kind="daily").count(), 1)

    def test_a_past_day_or_one_published_at_night_is_not_sent(self):
        self.daily(day=TODAY - timedelta(days=1))
        with mock.patch("django.utils.timezone.now", return_value=at(TODAY, 22)):
            self.daily(title="Late")
        self.assertFalse(PushMessage.objects.filter(kind="daily").exists())

    def test_unpublished_before_six_it_is_dropped(self):
        daily = self.daily(day=TODAY + timedelta(days=1))
        DailyMessage.objects.filter(pk=daily.pk).update(status="rejected")
        self.assertEqual(self.send(at(TODAY + timedelta(days=1), 6, 1)), {"sent": 0, "dropped": 1, "reached": 0})
        self.assertEqual(self.firebase.sent, [])


class EventTests(Members):
    def test_a_new_event_goes_to_members_who_turned_events_on(self):
        event = self.event()
        message = PushMessage.objects.get(kind="event")
        day = TODAY + timedelta(days=3)
        self.assertEqual(message.title, "New event: Youth camp")
        self.assertEqual(message.body, f"{day:%A} {day.day} {day:%B} at 10:00, Main church")
        self.send()
        self.assertEqual(self.firebase.tokens(), [TOKEN_A])
        sent = self.firebase.sent[0]
        self.assertEqual(sent["data"], {"open": "event", "branch": "alpha", "id": str(event.pk)})
        self.assertEqual(sent["android"]["notification"]["channel_id"], "events")

    def test_changing_an_event_sends_nothing_more(self):
        event = self.event()
        self.send()
        event.title = "Youth camp (moved)"
        event.save()
        self.assertEqual(PushMessage.objects.filter(kind="event").count(), 1)

    def test_an_event_that_has_started_is_not_announced(self):
        self.event(day=TODAY, start=time(9, 0))
        self.assertFalse(PushMessage.objects.filter(kind="event").exists())

    def test_at_night_it_waits_until_seven_but_never_past_the_start(self):
        with mock.patch("django.utils.timezone.now", return_value=at(TODAY, 22)):
            self.event()
            self.event(day=TODAY + timedelta(days=1), start=time(6, 30), title="Dawn prayer")
        self.assertEqual(PushMessage.objects.get(kind="event").send_after, at(TODAY + timedelta(days=1), 7))
        self.assertEqual(PushMessage.objects.filter(kind="event").count(), 1)

    def test_a_deleted_event_is_dropped(self):
        with mock.patch("django.utils.timezone.now", return_value=at(TODAY, 22)):
            event = self.event()
        event.delete()
        self.assertEqual(self.send(at(TODAY + timedelta(days=1), 7, 1))["dropped"], 1)
        self.assertEqual(self.firebase.sent, [])

    def test_a_failure_while_queueing_never_stops_the_save(self):
        with mock.patch.object(push, "queue_event", side_effect=RuntimeError("boom")), \
                self.assertLogs("church_erp.content.push_signals", "ERROR"):
            event = self.event()
        self.assertTrue(Activity.objects.filter(pk=event.pk).exists())


class SwitchesTests(PushTestCase):
    def test_a_phone_registers_with_all_four_switches(self):
        answer = APIClient().post(reverse("app-devices"), {
            "token": TOKEN_A, "branch": "alpha", "live": True, "daily": True, "events": True, "notices": True,
        }, format="json")
        self.assertEqual(answer.status_code, 200)
        device = PushDevice.objects.get(token=TOKEN_A)
        self.assertEqual((device.live, device.daily, device.events, device.notices), (True, True, True, True))

    def test_one_switch_on_keeps_the_phone(self):
        answer = APIClient().post(reverse("app-devices"), {"token": TOKEN_A, "branch": "alpha", "events": True}, format="json")
        self.assertTrue(answer.json()["registered"])

    def test_a_signed_out_phone_with_every_switch_off_is_forgotten(self):
        self.phone(TOKEN_A, self.alpha)
        self.phone(TOKEN_B, self.alpha, daily=True)
        push.tidy(at(TODAY, 10))
        self.assertEqual(list(PushDevice.objects.values_list("token", flat=True)), [TOKEN_B])


class StaffAlertTests(PushTestCase):
    def test_everything_under_the_bell_goes_to_a_signed_in_phone(self):
        self.phone(TOKEN_A, self.alpha, user=self.elder)
        for kind in PUSH_TITLES:
            notify([self.elder], kind, f"About {kind}.", "/dashboard/workspace/meetings/4")
        self.assertEqual(PushMessage.objects.filter(kind="staff").count(), len(PUSH_TITLES))
        self.send()
        titles = sorted(message["notification"]["title"] for message in self.firebase.sent)
        self.assertEqual(titles, sorted(PUSH_TITLES.values()))
        meeting = next(m for m in self.firebase.sent if m["notification"]["title"] == "A meeting invitation")
        self.assertEqual(meeting["data"], {"open": "dashboard", "link": "/dashboard/workspace/meetings/4"})
        self.assertEqual(Notification.objects.filter(person=self.elder).count(), len(PUSH_TITLES))

    def test_every_kind_has_a_phone_title(self):
        self.assertEqual(set(PUSH_TITLES), {kind for kind, _ in Notification.KINDS})

    def test_nothing_for_someone_not_signed_in_on_a_phone(self):
        notify([self.elder], "meeting_invited", "You're invited.", "/dashboard/workspace/meetings/4")
        self.assertFalse(PushMessage.objects.exists())

    def test_an_ai_draft_tells_the_branchs_minister_and_editors_signed_in_on_a_phone(self):
        self.phone(TOKEN_A, self.alpha, user=self.minister)
        self.phone(TOKEN_B, self.alpha, user=self.editor)
        self.phone(TOKEN_C, self.alpha, user=self.elder)  # Elders don't check daily messages.
        day = TODAY + timedelta(days=1)
        with mock.patch("django.utils.timezone.now", return_value=at(TODAY, 23)):
            draft = DailyMessage.objects.create(minister=self.rev, date=day, status="pending_review", ai_generated=True,
                                                title="Hope", message="Words.")
        messages = PushMessage.objects.filter(kind="staff")
        self.assertEqual(messages.count(), 2)
        self.assertEqual({m.send_after for m in messages}, {at(TODAY + timedelta(days=1), 6)})
        self.send(at(TODAY + timedelta(days=1), 6, 1))
        self.assertEqual(self.firebase.tokens(), sorted([TOKEN_A, TOKEN_B]))
        sent = self.firebase.sent[0]
        self.assertEqual(sent["notification"]["title"], "A daily message to check")
        self.assertEqual(sent["notification"]["body"],
                         f"Hope: for {day:%A} {day.day} {day:%B}. Please check it before it goes out.")
        self.assertEqual(sent["data"], {"open": "messages", "scope": "alpha"})
        self.assertEqual(draft.status, "pending_review")

    def test_a_draft_checked_before_six_is_not_sent(self):
        self.phone(TOKEN_A, self.alpha, user=self.minister)
        with mock.patch("django.utils.timezone.now", return_value=at(TODAY, 23)):
            draft = DailyMessage.objects.create(minister=self.rev, date=TODAY + timedelta(days=1), status="pending_review",
                                                ai_generated=True, title="Hope", message="Words.")
        DailyMessage.objects.filter(pk=draft.pk).update(status="rejected")
        self.assertEqual(self.send(at(TODAY + timedelta(days=1), 6, 1))["dropped"], 1)
        self.assertEqual(self.firebase.sent, [])

    def test_a_draft_written_by_staff_tells_nobody(self):
        self.phone(TOKEN_A, self.alpha, user=self.minister)
        DailyMessage.objects.create(minister=self.rev, date=TODAY + timedelta(days=1), status="pending_review",
                                    title="Hope", message="Words.")
        self.assertFalse(PushMessage.objects.exists())
