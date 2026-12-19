"""Meetings that repeat (T43)."""
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase
from django.utils import timezone

from church_erp.workspace import recurrence
from church_erp.workspace.models import (Deliverable, Meeting, MeetingAttendee, MeetingSeries, MeetingTemplate,
                                         Notification)

from .helpers import appoint
from .test_meetings import LIST, MeetingTestCase, detail

LUSAKA = ZoneInfo("Africa/Lusaka")
TUESDAY = date(2027, 1, 5)          # the first Tuesday of January 2027


def lusaka(day, hour=18, minute=0):
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=LUSAKA)


class RuleTests(SimpleTestCase):
    def test_weekly_and_every_two_weeks(self):
        self.assertEqual(recurrence.dates("weekly", TUESDAY, count=3),
                         [date(2027, 1, 5), date(2027, 1, 12), date(2027, 1, 19)])
        self.assertEqual(recurrence.dates("fortnightly", TUESDAY, count=3),
                         [date(2027, 1, 5), date(2027, 1, 19), date(2027, 2, 2)])

    def test_the_same_weekday_of_each_month(self):
        self.assertEqual(recurrence.dates("monthly_nth", TUESDAY, count=4),
                         [date(2027, 1, 5), date(2027, 2, 2), date(2027, 3, 2), date(2027, 4, 6)])
        # The third Sunday.
        self.assertEqual(recurrence.dates("monthly_nth", date(2027, 1, 17), count=3),
                         [date(2027, 1, 17), date(2027, 2, 21), date(2027, 3, 21)])

    def test_the_last_weekday_of_each_month_and_every_three_months(self):
        last_friday = date(2027, 1, 29)
        self.assertEqual(recurrence.dates("monthly_last", last_friday, count=3),
                         [date(2027, 1, 29), date(2027, 2, 26), date(2027, 3, 26)])
        self.assertEqual(recurrence.dates("quarterly_nth", TUESDAY, count=4),
                         [date(2027, 1, 5), date(2027, 4, 6), date(2027, 7, 6), date(2027, 10, 5)])
        self.assertEqual(recurrence.dates("quarterly_last", last_friday, count=2),
                         [date(2027, 1, 29), date(2027, 4, 30)])

    def test_the_same_date_each_month_across_the_year_end(self):
        self.assertEqual(recurrence.dates("monthly_day", date(2027, 11, 15), count=3),
                         [date(2027, 11, 15), date(2027, 12, 15), date(2028, 1, 15)])

    def test_until_includes_the_last_day_and_a_series_never_runs_past_a_year_or_52(self):
        self.assertEqual(recurrence.dates("weekly", TUESDAY, until=date(2027, 1, 19))[-1], date(2027, 1, 19))
        self.assertEqual(len(recurrence.dates("weekly", TUESDAY, count=200)), 52)
        monthly = recurrence.dates("monthly_nth", TUESDAY, until=date(2030, 1, 1))
        self.assertEqual((len(monthly), monthly[-1]), (13, date(2028, 1, 4)))

    def test_dates_that_cannot_repeat_that_way_are_refused_plainly(self):
        fifth_friday = date(2027, 1, 29)        # also the last Friday
        self.assertIn("fifth Friday", recurrence.fits("monthly_nth", fifth_friday))
        self.assertIsNone(recurrence.fits("monthly_last", fifth_friday))
        self.assertIn("isn't the last Tuesday", recurrence.fits("monthly_last", TUESDAY))
        self.assertIn("Not every month", recurrence.fits("monthly_day", date(2027, 1, 30)))
        self.assertEqual(recurrence.fits("daily", TUESDAY), "Choose how often the meeting repeats.")

    def test_rules_read_plainly(self):
        self.assertEqual([c["label"] for c in recurrence.choices(TUESDAY)], [
            "Every Tuesday", "Every two weeks on Tuesday", "Every month on the first Tuesday", "Every month on the 5th",
            "Every three months on the first Tuesday"])
        # The fourth Friday that is also the last: both are offered.
        labels = [c["label"] for c in recurrence.choices(date(2027, 2, 26))]
        self.assertIn("Every month on the fourth Friday", labels)
        self.assertIn("Every month on the last Friday", labels)
        self.assertIn("Every month on the 26th", labels)
        self.assertEqual(recurrence.words("monthly_day", date(2027, 1, 22)), "Every month on the 22nd")
        self.assertEqual(recurrence.words("monthly_day", date(2027, 1, 11)), "Every month on the 11th")


class SeriesTestCase(MeetingTestCase):
    def plan(self, user=None, rule="monthly_nth", count=4, **body):
        repeat = {"rule": rule, "count": count} if count else {"rule": rule, **body.pop("repeat", {})}
        return self.create(user or self.minister, starts_at=lusaka(TUESDAY).isoformat(),
                           ends_at=lusaka(TUESDAY, 20).isoformat(), repeat=repeat, **body)

    def series(self):
        return list(Meeting.objects.order_by("starts_at"))


class PlanTests(SeriesTestCase):
    def test_a_repeating_meeting_makes_one_meeting_per_date_with_the_same_people(self):
        response = self.plan(attendees=[self.elder.pk], venue="Vestry")
        self.assertEqual(response.status_code, 201, response.data)
        meetings = self.series()
        self.assertEqual([timezone.localtime(m.starts_at) for m in meetings],
                         [lusaka(date(2027, 1, 5)), lusaka(date(2027, 2, 2)), lusaka(date(2027, 3, 2)),
                          lusaka(date(2027, 4, 6))])
        self.assertTrue(all(m.ends_at - m.starts_at == timedelta(hours=2) for m in meetings))
        self.assertEqual({m.series_id for m in meetings}, {MeetingSeries.objects.get().pk})
        for m in meetings:
            self.assertEqual(m.venue, "Vestry")
            self.assertEqual(dict(m.attendees.values_list("person__username", "response")),
                             {"minister": "attending", "elder": "pending"})
        # The answer is the first meeting, with where it sits in the series.
        self.assertEqual(response.data["id"], meetings[0].pk)
        self.assertEqual(response.data["series"]["words"], "Every month on the first Tuesday")
        self.assertEqual((response.data["series"]["number"], response.data["series"]["total"]), (1, 4))
        self.assertEqual(response.data["series"]["next"]["id"], meetings[1].pk)
        self.assertEqual(response.data["series"]["next"]["ends_at"], meetings[1].ends_at)
        # One message, not four.
        note = Notification.objects.get(person=self.elder)
        self.assertEqual(note.text, "You're invited to Session meeting (A1), every month on the first Tuesday: "
                                    "4 meetings from Tue 05 Jan, 18:00")
        self.assertEqual(note.link, f"/dashboard/meetings/{meetings[0].pk}")

    def test_a_checklist_goes_on_every_meeting_and_each_person_is_told_once(self):
        appoint(self.elder, self.session_clerk, branch=self.a1)
        session = MeetingTemplate.objects.get(name="Session meeting", level="branch")
        response = self.plan(template=session.pk, count=3)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Deliverable.objects.filter(title="Minutes of the last meeting", assignee=self.elder).count(), 3)
        notes = Notification.objects.filter(person=self.elder, kind="deliverable_assigned")
        self.assertEqual(notes.count(), 1)
        self.assertEqual(notes.get().text, "Please prepare Minutes of the last meeting for each Session meeting "
                                           "(3 meetings), the first by Sat 02 Jan")
        # The elder takes part in each meeting, so can open it.
        self.assertEqual(MeetingAttendee.objects.filter(person=self.elder).count(), 3)

    def test_until_a_date(self):
        response = self.plan(rule="weekly", count=None, repeat={"until": "2027-01-26"})
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Meeting.objects.count(), 4)

    def test_wrong_repeats_are_refused_with_a_reason(self):
        cases = [
            ({"rule": "weekly"}, "how many meetings"),
            ({"rule": "weekly", "count": 3, "until": "2027-02-01"}, "how many meetings"),
            ({"rule": "weekly", "count": 1}, "at least 2"),
            ({"rule": "weekly", "count": 53}, "up to 52"),
            ({"rule": "monthly_last", "count": 3}, "isn't the last Tuesday"),
            ({"rule": "weekly", "until": "2027-01-05"}, "after the first"),
            ({"rule": "weekly", "until": "2028-06-01"}, "up to a year"),
            ({"rule": "monthly_nth", "until": "2027-01-20"}, "only one meeting"),
            ({"rule": "hourly", "count": 3}, "how often"),
        ]
        for repeat, words in cases:
            with self.subTest(repeat=repeat):
                response = self.create(self.minister, starts_at=lusaka(TUESDAY).isoformat(), repeat=repeat)
                self.assertEqual(response.status_code, 400)
                self.assertIn(words, str(response.data["repeat"]))
        self.assertFalse(Meeting.objects.exists())

    def test_only_someone_who_may_plan_there_can_plan_a_series(self):
        self.assertEqual(self.plan(self.elder_a2).status_code, 403)
        self.assertFalse(Meeting.objects.exists())

    def test_the_list_says_which_meetings_repeat(self):
        self.plan()
        self.make(title="One-off", starts_at=lusaka(date(2027, 1, 7)))
        rows = self.as_(self.minister).get(LIST + "?when=all").data["results"]
        self.assertEqual([(r["title"], r["repeats"]) for r in rows[:3]], [
            ("Session meeting", "Every month on the first Tuesday"), ("One-off", None),
            ("Session meeting", "Every month on the first Tuesday")])
        one_off = self.as_(self.minister).get(detail(Meeting.objects.get(title="One-off"))).data
        self.assertIsNone(one_off["series"])


class ChangeTests(SeriesTestCase):
    def setUp(self):
        super().setUp()
        self.plan(attendees=[self.elder.pk])
        self.jan, self.feb, self.mar, self.apr = self.series()
        Notification.objects.all().delete()

    def patch(self, meeting, body, user=None):
        return self.as_(user or self.minister).patch(detail(meeting), body, format="json")

    def test_changing_one_meeting_leaves_the_others(self):
        response = self.patch(self.feb, {"venue": "Church hall"})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([m.venue for m in self.series()], ["", "Church hall", "", ""])
        self.assertEqual(Notification.objects.filter(person=self.elder).count(), 1)

    def test_changing_this_and_the_ones_after_it(self):
        response = self.patch(self.feb, {"scope": "following", "venue": "Church hall",
                                         "starts_at": lusaka(date(2027, 2, 2), 17, 30).isoformat(),
                                         "ends_at": lusaka(date(2027, 2, 2), 19).isoformat()})
        self.assertEqual(response.status_code, 200, response.data)
        jan, feb, mar, apr = self.series()
        self.assertEqual([m.venue for m in (jan, feb, mar, apr)], ["", "Church hall", "Church hall", "Church hall"])
        self.assertEqual(timezone.localtime(jan.starts_at), lusaka(date(2027, 1, 5)))
        self.assertEqual([timezone.localtime(m.starts_at) for m in (feb, mar, apr)],
                         [lusaka(date(2027, 2, 2), 17, 30), lusaka(date(2027, 3, 2), 17, 30), lusaka(date(2027, 4, 6), 17, 30)])
        self.assertTrue(all(m.ends_at - m.starts_at == timedelta(minutes=90) for m in (feb, mar, apr)))
        note = Notification.objects.get(person=self.elder)
        self.assertEqual(note.text, "Session meeting (A1) has changed for 3 meetings, the first now Tue 02 Feb, 17:30")

    def test_moving_the_day_moves_the_rest_by_the_rule_and_starts_a_new_series(self):
        response = self.patch(self.feb, {"scope": "following", "starts_at": lusaka(date(2027, 2, 3)).isoformat(),
                                         "ends_at": lusaka(date(2027, 2, 3), 20).isoformat()})
        self.assertEqual(response.status_code, 200, response.data)
        jan, feb, mar, apr = self.series()
        # The first Wednesday of each month from February on.
        self.assertEqual([timezone.localtime(m.starts_at).date() for m in (feb, mar, apr)],
                         [date(2027, 2, 3), date(2027, 3, 3), date(2027, 4, 7)])
        self.assertNotEqual(jan.series_id, feb.series_id)
        self.assertEqual(response.data["series"]["words"], "Every month on the first Wednesday")
        self.assertEqual((response.data["series"]["number"], response.data["series"]["total"]), (1, 3))
        self.assertEqual(self.as_(self.minister).get(detail(jan)).data["series"]["total"], 1)

    def test_moving_the_first_meetings_day_keeps_one_series(self):
        response = self.patch(self.jan, {"scope": "following", "starts_at": lusaka(date(2027, 1, 12)).isoformat(),
                                         "ends_at": lusaka(date(2027, 1, 12), 20).isoformat()})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(MeetingSeries.objects.count(), 1)
        self.assertEqual(response.data["series"]["words"], "Every month on the second Tuesday")
        self.assertEqual([timezone.localtime(m.starts_at).date() for m in self.series()],
                         [date(2027, 1, 12), date(2027, 2, 9), date(2027, 3, 9), date(2027, 4, 13)])

    def test_a_new_day_that_cannot_follow_the_rule_is_refused(self):
        response = self.patch(self.feb, {"scope": "following", "starts_at": lusaka(date(2027, 3, 30)).isoformat(),
                                         "ends_at": lusaka(date(2027, 3, 30), 20).isoformat()})
        self.assertEqual(response.status_code, 400)
        self.assertIn("fifth Tuesday", str(response.data))
        self.assertEqual(timezone.localtime(self.series()[1].starts_at), lusaka(date(2027, 2, 2)))

    def test_cancelled_meetings_stay_cancelled_and_are_not_changed(self):
        self.as_(self.minister).post(detail(self.mar, "cancel"))
        self.patch(self.feb, {"scope": "following", "venue": "Hall"})
        self.assertEqual([(m.venue, m.status) for m in self.series()],
                         [("", "scheduled"), ("Hall", "scheduled"), ("", "cancelled"), ("Hall", "scheduled")])

    def test_only_organisers_change_a_series(self):
        self.assertEqual(self.patch(self.feb, {"scope": "following", "venue": "X"}, user=self.elder).status_code, 403)
        self.assertEqual(self.patch(self.feb, {"scope": "everything", "venue": "X"}).status_code, 400)
        self.assertEqual({m.venue for m in self.series()}, {""})

    def test_cancelling_this_and_the_ones_after_it(self):
        response = self.as_(self.minister).post(detail(self.feb, "cancel"), {"scope": "following"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([m.status for m in self.series()], ["scheduled", "cancelled", "cancelled", "cancelled"])
        note = Notification.objects.get(person=self.elder)
        self.assertEqual(note.text, "Session meeting (A1) has been cancelled from Tue 02 Feb, 18:00 on: 3 meetings")
        self.assertEqual(self.as_(self.elder).post(detail(self.jan, "cancel"), {"scope": "following"},
                                                   format="json").status_code, 403)

    def test_cancelling_one_meeting_leaves_the_others(self):
        self.as_(self.minister).post(detail(self.feb, "cancel"))
        self.assertEqual([m.status for m in self.series()], ["scheduled", "cancelled", "scheduled", "scheduled"])
        jan = self.as_(self.minister).get(detail(self.jan)).data["series"]
        self.assertEqual((jan["following"], jan["next"]["id"]), (2, self.mar.pk))

    def test_inviting_to_this_and_the_ones_after_it(self):
        response = self.as_(self.minister).post(detail(self.mar, "attendees"),
                                                {"add": [self.elder_a2.pk], "scope": "following"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([m.attendees.filter(person=self.elder_a2).exists() for m in self.series()],
                         [False, False, True, True])
        self.assertEqual(Notification.objects.get(person=self.elder_a2).text,
                         "You're invited to Session meeting (A1), every month on the first Tuesday: "
                         "2 meetings from Tue 02 Mar, 18:00")
        self.as_(self.minister).post(detail(self.jan, "attendees"), {"remove": [self.elder.pk], "scope": "following"},
                                     format="json")
        self.assertFalse(MeetingAttendee.objects.filter(person=self.elder).exists())

    def test_someone_invited_can_answer_for_the_rest(self):
        url = detail(self.feb, "respond")
        response = self.as_(self.elder).post(url, {"response": "apologies", "scope": "following"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([m.attendees.get(person=self.elder).response for m in self.series()],
                         ["pending", "apologies", "apologies", "apologies"])
        self.as_(self.elder).post(detail(self.jan, "respond"), {"response": "attending"}, format="json")
        self.assertEqual([m.attendees.get(person=self.elder).response for m in self.series()],
                         ["attending", "apologies", "apologies", "apologies"])

    def test_the_next_meeting_is_one_the_person_can_open(self):
        self.as_(self.minister).post(detail(self.feb, "attendees"), {"remove": [self.elder.pk]}, format="json")
        series = self.as_(self.elder).get(detail(self.jan)).data["series"]
        self.assertEqual((series["number"], series["total"], series["next"]["id"]), (1, 4, self.mar.pk))
