"""Reminders on the phone for the workspace (T40, from AGENT_EXECUTION_PLAN.md Task 8.7).

- The evening before a meeting (17:00 to 21:00, Zambia time), everyone invited who hasn't sent
  apologies gets "Tomorrow: <meeting>".
- Each morning (07:00 to 20:00), everyone with work to prepare that is due within a week, or
  overdue, gets one message saying how much.

They go only to people signed in to the app on a phone (`queue_for_person`), each once
(`ReminderSent`). The regular call that cron-job.org makes every 10 minutes runs them, so no new
scheduled job is needed. Outside those hours nothing is sent, so nothing arrives stale."""
from datetime import datetime, time, timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from church_erp.content.push import _staff_devices, queue_for_person

from .models import Deliverable, Meeting, MeetingAttendee, ReminderSent

EVENING = (time(17, 0), time(21, 0))
MORNING = (time(7, 0), time(20, 0))
WEEK = 7


def _within(moment, hours):
    start, end = hours
    return start <= moment.time() < end


def _on_a_phone(person, now):
    return _staff_devices(person, now).exists()


def _once(person, key, day):
    """True the first time for this person, key and day; False after that."""
    try:
        with transaction.atomic():
            ReminderSent.objects.create(person=person, key=key, day=day)
        return True
    except IntegrityError:
        return False


def _short_day(day):
    return f"{day:%a} {day.day} {day:%b}"


def meeting_text(meeting):
    from .meetings import place_title

    start = timezone.localtime(meeting.starts_at)
    where = meeting.venue or ("Online" if meeting.online_link else "")
    parts = [f"{start:%H:%M}", where, place_title(meeting)]
    return ", ".join(p for p in parts if p)


def work_text(rows, today):
    """One line about what is due: the one item by name, or how many."""
    overdue = [r for r in rows if r.due_on < today]
    soon = [r for r in rows if r.due_on >= today]
    if len(rows) == 1:
        row = rows[0]
        if overdue:
            return f"{row.title} for {row.meeting.title} was due on {_short_day(row.due_on)}."
        when = "today" if row.due_on == today else f"by {_short_day(row.due_on)}"
        return f"{row.title} for {row.meeting.title} is due {when}."
    parts = []
    if soon:
        parts.append(f"{len(soon)} thing{'s' if len(soon) != 1 else ''} due this week")
    if overdue:
        parts.append(f"{len(overdue)} overdue")
    return f"{', '.join(parts)}."


def meeting_reminders(now):
    local = timezone.localtime(now)
    if not _within(local, EVENING):
        return 0
    tomorrow = local.date() + timedelta(days=1)
    zone = timezone.get_current_timezone()
    start = datetime.combine(tomorrow, time.min, zone)
    meetings = Meeting.objects.filter(status=Meeting.SCHEDULED, starts_at__gte=start,
                                      starts_at__lt=start + timedelta(days=1)).select_related("branch", "presbytery")
    sent = 0
    for meeting in meetings:
        rows = (MeetingAttendee.objects.filter(meeting=meeting, person__is_active=True)
                .exclude(response=MeetingAttendee.APOLOGIES).select_related("person"))
        for row in rows:
            # Someone not signed in to the app now may be later this evening, so nothing is noted.
            if not _on_a_phone(row.person, now) or not _once(row.person, f"meeting:{meeting.pk}", tomorrow):
                continue
            if queue_for_person(row.person, f"Tomorrow: {meeting.title}", meeting_text(meeting),
                                f"/dashboard/meetings/{meeting.pk}"):
                sent += 1
    return sent


def work_reminders(now):
    local = timezone.localtime(now)
    if not _within(local, MORNING):
        return 0
    today = local.date()
    rows = (Deliverable.objects.filter(status__in=Deliverable.OPEN, assignee__isnull=False, assignee__is_active=True,
                                       due_on__lt=today + timedelta(days=WEEK))
            .exclude(meeting__status=Meeting.CANCELLED).select_related("assignee", "meeting").order_by("due_on", "pk"))
    by_person = {}
    for row in rows:
        by_person.setdefault(row.assignee, []).append(row)
    sent = 0
    for person, items in by_person.items():
        if not _on_a_phone(person, now) or not _once(person, "work", today):
            continue
        if queue_for_person(person, "Work to prepare", work_text(items, today), "/dashboard/deliverables"):
            sent += 1
    return sent


def send_reminders(now=None):
    now = now or timezone.now()
    return {"meetings": meeting_reminders(now), "work": work_reminders(now)}
