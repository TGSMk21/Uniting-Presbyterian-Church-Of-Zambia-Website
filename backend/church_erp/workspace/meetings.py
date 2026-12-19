"""Meetings and the calendar (AGENT_EXECUTION_PLAN.md, Task 8.3).

A meeting is seen by its attendees and by whoever may organise meetings at its place
(decision D8.5), and managed by its organiser and those same organisers. Everyone
else gets "not found", so the API never confirms that someone else's meeting exists."""
import hashlib
import secrets
from datetime import datetime, time, timedelta, timezone as dt_timezone

from django.db import transaction
from django.db.models import Count, Q
from django.http import Http404, HttpResponse
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from church_erp.core.models import Branch, Presbytery

from . import recurrence, scopes
from .models import (BRANCH, LEVELS, PRESBYTERY, SYNOD, Appointment, CalendarFeed, Meeting, MeetingAttendee,
                     MeetingSeries, MeetingTemplate, Position)
from .notify import notify
from .structure_views import IsWorkspaceMember, members, person_name, place

DEFAULT_LENGTH = timedelta(hours=2)
CHANGES_TOLD = ("starts_at", "ends_at", "venue", "online_link")
THIS, FOLLOWING = "this", "following"     # one meeting of a series, or it and the ones after it (T43)


# --- Who may see and manage -------------------------------------------------------------

def apply_template(meeting, template, actor, *, tell=True):
    from .deliverables import apply_template as apply
    return apply(meeting, template, actor, tell=tell)


def meeting_deliverables(meeting, user):
    from .deliverables import meeting_deliverables as rows
    return rows(meeting, user)


def meeting_documents(meeting, user):
    from .documents import meeting_documents as rows
    return rows(meeting, user)


def managing(user):
    """The meetings `user` manages, as a query: the same answer as can_manage, in one go."""
    places = scopes.organising_places(user)
    rule = Q(organiser=user) | Q(level=BRANCH, branch__in=places["branches"]) \
        | Q(level=PRESBYTERY, presbytery__in=places["presbyteries"])
    if places["synod"]:
        rule |= Q(level=SYNOD)
    return rule


def managed_meetings(user):
    if user.is_superuser:
        return Meeting.objects.all()
    return Meeting.objects.filter(managing(user))


def visible_meetings(user):
    if user.is_superuser:
        return Meeting.objects.all()
    seen = Q(attendees__person=user) | managing(user)
    return Meeting.objects.filter(pk__in=Meeting.objects.filter(seen).values("pk"))


def can_manage(user, meeting):
    if user.is_superuser or meeting.organiser_id == user.pk:
        return True
    return scopes.can_organise(user, meeting.level, branch=meeting.branch, presbytery=meeting.presbytery)


def place_title(meeting):
    if meeting.level == SYNOD:
        return "Synod of Zambia"
    if meeting.level == PRESBYTERY:
        return f"{meeting.presbytery.name} Presbytery" if meeting.presbytery else "Presbytery"
    return meeting.branch.name if meeting.branch else ""


# --- Serializers ------------------------------------------------------------------------

class PeopleIdsField(serializers.ListField):
    """Workspace members, by id."""
    child = serializers.IntegerField(min_value=1)

    def to_internal_value(self, data):
        ids = list(dict.fromkeys(super().to_internal_value(data)))[:200]
        people = list(members().filter(pk__in=ids))
        if len(people) != len(ids):
            raise serializers.ValidationError("Choose people who use the shared workspace.")
        return people


def https_only(value):
    if value and not value.lower().startswith("https://"):
        raise serializers.ValidationError("Use the call's full https:// address.")
    return value


class RepeatSerializer(serializers.Serializer):
    """How a new meeting repeats (T43): a rule, and either how many meetings or the last date."""
    rule = serializers.ChoiceField(choices=recurrence.RULES,
                                   error_messages={"invalid_choice": "Choose how often the meeting repeats."})
    count = serializers.IntegerField(min_value=2, max_value=recurrence.MOST, required=False, error_messages={
        "min_value": "A repeating meeting needs at least 2 meetings.",
        "max_value": f"A series can have up to {recurrence.MOST} meetings.",
        "invalid": "Say how many meetings there will be."})
    until = serializers.DateField(required=False)

    def validate(self, attrs):
        if ("count" in attrs) == ("until" in attrs):
            raise serializers.ValidationError("Say how many meetings there will be, or the date of the last one.")
        return attrs


def scope_of(request):
    scope = request.data.get("scope", THIS) if hasattr(request.data, "get") else THIS
    if scope not in (THIS, FOLLOWING):
        raise serializers.ValidationError({"scope": ["Choose this meeting, or this and the ones after it."]})
    return scope


def local_day(moment):
    return timezone.localtime(moment).date()


def at(day, clock):
    """`day` at the local time of day `clock` (an aware local datetime)."""
    return timezone.make_aware(datetime.combine(day, clock.time().replace(tzinfo=None)), timezone.get_current_timezone())


class MeetingWriteSerializer(serializers.ModelSerializer):
    branch = serializers.SlugRelatedField(slug_field="slug", queryset=Branch.objects.filter(is_active=True),
                                          required=False, allow_null=True)
    presbytery = serializers.SlugRelatedField(slug_field="slug", queryset=Presbytery.objects.all(),
                                              required=False, allow_null=True)
    attendees = PeopleIdsField(required=False, write_only=True)
    template = serializers.PrimaryKeyRelatedField(queryset=MeetingTemplate.objects.filter(is_active=True),
                                                  required=False, allow_null=True, write_only=True)
    online_link = serializers.URLField(required=False, allow_blank=True, validators=[https_only])
    repeat = RepeatSerializer(required=False, allow_null=True, write_only=True)

    class Meta:
        model = Meeting
        fields = ["title", "level", "branch", "presbytery", "starts_at", "ends_at", "venue", "online_link", "agenda",
                  "attendees", "template", "repeat"]
        extra_kwargs = {"title": {"allow_blank": False}}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance is not None:
            # A meeting's level and place are set once.
            for name in ("level", "branch", "presbytery", "attendees", "template", "repeat"):
                self.fields.pop(name)

    def validate(self, attrs):
        if self.instance is None:
            level, branch, presbytery = attrs["level"], attrs.get("branch"), attrs.get("presbytery")
            if level == BRANCH and (branch is None or presbytery is not None):
                raise serializers.ValidationError({"branch": ["Choose the branch the meeting is for."]})
            if level == PRESBYTERY and (presbytery is None or branch is not None):
                raise serializers.ValidationError({"presbytery": ["Choose the presbytery the meeting is for."]})
            if level == SYNOD and (branch is not None or presbytery is not None):
                raise serializers.ValidationError({"level": ["A synod meeting isn't for one branch or presbytery."]})
            template = attrs.get("template")
            if template is not None and template.level != level:
                raise serializers.ValidationError({"template": ["This checklist is for a different kind of meeting."]})
        starts = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts and ends and ends <= starts:
            raise serializers.ValidationError({"ends_at": ["The meeting must end after it starts."]})
        repeat = attrs.get("repeat")
        if repeat:
            first = local_day(starts)
            problem = recurrence.fits(repeat["rule"], first)
            if problem:
                raise serializers.ValidationError({"repeat": [problem]})
            until = repeat.get("until")
            if until is not None and until <= first:
                raise serializers.ValidationError({"repeat": ["The last meeting must be after the first."]})
            if until is not None and until > first + recurrence.LONGEST:
                raise serializers.ValidationError({"repeat": ["A series can run for up to a year. Plan the next one when it ends."]})
            days = recurrence.dates(repeat["rule"], first, count=repeat.get("count"), until=until)
            if len(days) < 2:
                raise serializers.ValidationError({"repeat": ["There's only one meeting before that date. Choose a later last date."]})
            attrs["repeat"] = {**repeat, "days": days}
        return attrs


def attendee_row(row):
    return {"id": row.person_id, "name": person_name(row.person), "branch": place(row.person.branch),
            "response": row.response, "present": row.present}


def repeat_words(meeting):
    series = meeting.series
    return recurrence.words(series.rule, series.first_on) if series else None


def series_answer(meeting, user):
    """Where this meeting sits in its series, or None (T43)."""
    if meeting.series_id is None:
        return None
    rows = list(Meeting.objects.filter(series_id=meeting.series_id).order_by("starts_at", "pk")
                .values_list("pk", "starts_at", "status", "ends_at"))
    ids = [row[0] for row in rows]
    after = [row for row in rows if row[1] > meeting.starts_at and row[2] == Meeting.SCHEDULED]
    seen = set(visible_meetings(user).filter(pk__in=[row[0] for row in after]).values_list("pk", flat=True))
    upcoming = next((row for row in after if row[0] in seen), None)
    return {
        "id": meeting.series_id, "words": repeat_words(meeting),
        "number": ids.index(meeting.pk) + 1, "total": len(ids), "following": len(after),
        "next": {"id": upcoming[0], "starts_at": upcoming[1], "ends_at": upcoming[3]} if upcoming else None,
    }


def from_here(meeting):
    """This meeting and the series' scheduled meetings after it, in order (T43)."""
    if meeting.series_id is None:
        return [meeting]
    later = list(Meeting.objects.filter(series_id=meeting.series_id, status=Meeting.SCHEDULED,
                                        starts_at__gt=meeting.starts_at).select_related("branch", "presbytery")
                 .order_by("starts_at", "pk"))
    return [meeting, *later]


def meeting_summary(meeting, user, *, attendee=None):
    return {
        "id": meeting.pk, "title": meeting.title, "level": meeting.level,
        "branch": place(meeting.branch), "presbytery": place(meeting.presbytery), "place_title": place_title(meeting),
        "starts_at": meeting.starts_at, "ends_at": meeting.ends_at, "venue": meeting.venue,
        "online_link": meeting.online_link, "status": meeting.status,
        "organiser": {"id": meeting.organiser_id, "name": person_name(meeting.organiser)} if meeting.organiser else None,
        "my_response": attendee.response if attendee else None,
        "attendee_count": getattr(meeting, "attendee_count", None),
        "has_started": meeting.starts_at <= timezone.now(),
        "repeats": repeat_words(meeting),
    }


# --- The API ----------------------------------------------------------------------------

def parse_day(value):
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


class MeetingPages(PageNumberPagination):
    page_size = 100     # a whole month at once, for the calendar


class MeetingViewSet(viewsets.ModelViewSet):
    permission_classes = [IsWorkspaceMember]
    pagination_class = MeetingPages
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        rows = visible_meetings(self.request.user).select_related("branch", "presbytery", "organiser", "series") \
            .order_by("starts_at", "pk")
        if self.action != "list":
            return rows
        params, now = self.request.query_params, timezone.now()
        start, end = parse_day(params.get("from")), parse_day(params.get("to"))
        zone = timezone.get_current_timezone()
        if start and end and start <= end <= start + timedelta(days=62):
            rows = rows.filter(starts_at__gte=datetime.combine(start, time.min, zone),
                               starts_at__lt=datetime.combine(end + timedelta(days=1), time.min, zone))
        elif params.get("when") == "past":
            rows = rows.filter(starts_at__lt=now).order_by("-starts_at", "-pk")
        elif params.get("when") != "all":
            # Upcoming includes today's earlier meetings, so a meeting doesn't vanish while it's on.
            rows = rows.filter(starts_at__gte=timezone.localtime(now).replace(hour=0, minute=0, second=0, microsecond=0))
        if params.get("mine") == "1":
            # A subquery, so the attendee count below still counts everyone.
            rows = rows.filter(pk__in=MeetingAttendee.objects.filter(person=self.request.user).values("meeting_id"))
        return rows.annotate(attendee_count=Count("attendees", distinct=True))

    def get_serializer_class(self):
        return MeetingWriteSerializer

    def managed(self):
        meeting = self.get_object()
        if not can_manage(self.request.user, meeting):
            raise PermissionDenied("Only the meeting's organisers can do this.")
        return meeting

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        mine = {a.meeting_id: a for a in MeetingAttendee.objects.filter(person=request.user,
                                                                          meeting__in=[m.pk for m in page])}
        rows = [meeting_summary(m, request.user, attendee=mine.get(m.pk)) for m in page]
        return self.get_paginated_response(rows)

    def detail_answer(self, meeting):
        user = self.request.user
        rows = list(meeting.attendees.select_related("person__branch"))
        mine = next((row for row in rows if row.person_id == user.pk), None)
        return {
            **meeting_summary(meeting, user, attendee=mine), "attendee_count": len(rows),
            "agenda": meeting.agenda,
            "attendees": [attendee_row(row) for row in rows],
            "can_manage": can_manage(user, meeting),
            "is_organiser": meeting.organiser_id == user.pk,
            "deliverables": meeting_deliverables(meeting, user),
            "documents": meeting_documents(meeting, user),
            "series": series_answer(meeting, user),
        }

    def retrieve(self, request, *args, **kwargs):
        return Response(self.detail_answer(self.get_object()))

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        if not scopes.can_organise(request.user, values["level"], branch=values.get("branch"),
                                   presbytery=values.get("presbytery")):
            raise PermissionDenied("You can't plan meetings there.")
        people = values.pop("attendees", [])
        template = values.pop("template", None)
        repeat = values.pop("repeat", None)
        if repeat:
            meeting = plan_series(values, people, template, repeat, request.user)
            return Response(self.detail_answer(meeting), status=status.HTTP_201_CREATED)
        with transaction.atomic():
            meeting = Meeting.objects.create(organiser=request.user, **values)
            MeetingAttendee.objects.create(meeting=meeting, person=request.user, response=MeetingAttendee.ATTENDING)
            invited = add_attendees(meeting, people)
        tell_invited(meeting, invited, request.user)
        if template is not None:
            apply_template(meeting, template, request.user)
        return Response(self.detail_answer(meeting), status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        meeting = self.managed()
        scope = scope_of(request)
        before = {name: getattr(meeting, name) for name in CHANGES_TOLD}
        serializer = self.get_serializer(meeting, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if scope == FOLLOWING and meeting.series_id is not None:
            change_following(meeting, dict(serializer.validated_data), request.user)
            meeting.refresh_from_db()
            return Response(self.detail_answer(meeting))
        serializer.save()
        if meeting.status == Meeting.SCHEDULED and any(getattr(meeting, n) != before[n] for n in CHANGES_TOLD):
            notify(attendee_people(meeting), "meeting_changed",
                   f"{meeting.title} ({place_title(meeting)}) has changed: {when(meeting)}",
                   link_to(meeting), actor=request.user)
        return Response(self.detail_answer(meeting))

    @action(detail=True, methods=["post"])
    def cancel(self, request, *args, **kwargs):
        meeting = self.managed()
        if scope_of(request) == FOLLOWING and meeting.series_id is not None:
            cancel_following(meeting, request.user)
            meeting.refresh_from_db()
            return Response(self.detail_answer(meeting))
        if meeting.status != Meeting.CANCELLED:
            meeting.status = Meeting.CANCELLED
            meeting.save(update_fields=["status", "updated_at"])
            notify(attendee_people(meeting), "meeting_cancelled",
                   f"{meeting.title} on {when(meeting)} has been cancelled", link_to(meeting), actor=request.user)
        return Response(self.detail_answer(meeting))

    @action(detail=True, methods=["post"])
    def attendees(self, request, *args, **kwargs):
        meeting = self.managed()
        field = PeopleIdsField(required=False)
        add = field.run_validation(request.data.get("add", [])) if request.data.get("add") else []
        remove_ids = {int(i) for i in request.data.get("remove", []) if str(i).isdigit()}
        meetings = from_here(meeting) if scope_of(request) == FOLLOWING else [meeting]
        invited = {}
        with transaction.atomic():
            for one in meetings:
                for person in add_attendees(one, add):
                    invited.setdefault(person.pk, (person, []))[1].append(one)
                removed = list(one.attendees.filter(person_id__in=remove_ids).exclude(person_id=one.organiser_id)
                               .values_list("person_id", flat=True))
                one.attendees.filter(person_id__in=removed).delete()
                # Their unfinished work waits for someone else; what they handed in stays theirs.
                one.deliverables.filter(assignee_id__in=removed, status__in=("todo", "changes")).update(assignee=None)
        for person, theirs in invited.values():
            if len(theirs) == 1:
                tell_invited(theirs[0], [person], request.user)
            else:
                tell_invited_series(theirs, [person], request.user)
        return Response(self.detail_answer(meeting))

    @action(detail=True, methods=["post"])
    def respond(self, request, *args, **kwargs):
        meeting = self.get_object()
        answer = request.data.get("response")
        if answer not in (MeetingAttendee.ATTENDING, MeetingAttendee.APOLOGIES):
            raise serializers.ValidationError({"response": ["Answer Attending or Sending apologies."]})
        row = meeting.attendees.filter(person=request.user).first()
        if row is None:
            raise Http404
        row.response = answer
        row.save(update_fields=["response"])
        if scope_of(request) == FOLLOWING and meeting.series_id is not None:
            # The same answer for the rest of the series they're invited to, not yet started.
            MeetingAttendee.objects.filter(
                person=request.user, meeting__in=[m.pk for m in from_here(meeting)[1:]],
                meeting__starts_at__gt=timezone.now()).update(response=answer)
        return Response(self.detail_answer(meeting))

    @action(detail=True, methods=["post"])
    def attendance(self, request, *args, **kwargs):
        meeting = self.managed()
        if meeting.starts_at > timezone.now():
            raise serializers.ValidationError({"present": ["Attendance is recorded once the meeting has started."]})
        present = {int(i) for i in request.data.get("present", []) if str(i).isdigit()}
        with transaction.atomic():
            for row in meeting.attendees.all():
                row.present = row.person_id in present
                row.save(update_fields=["present"])
            if meeting.status == Meeting.SCHEDULED:
                meeting.status = Meeting.HELD
                meeting.save(update_fields=["status", "updated_at"])
        return Response(self.detail_answer(meeting))

    @action(detail=True, methods=["post"])
    def copy(self, request, *args, **kwargs):
        meeting = self.managed()
        # A new meeting needs the right to plan there now, not just to manage this one.
        if not scopes.can_organise(request.user, meeting.level, branch=meeting.branch, presbytery=meeting.presbytery):
            raise PermissionDenied("You can't plan meetings there any more.")
        starts = serializers.DateTimeField().run_validation(request.data.get("starts_at"))
        length = (meeting.ends_at - meeting.starts_at) if meeting.ends_at else None
        with transaction.atomic():
            copy = Meeting.objects.create(
                title=meeting.title, level=meeting.level, branch=meeting.branch, presbytery=meeting.presbytery,
                starts_at=starts, ends_at=starts + length if length else None, venue=meeting.venue,
                online_link=meeting.online_link, agenda=meeting.agenda, organiser=request.user)
            MeetingAttendee.objects.create(meeting=copy, person=request.user, response=MeetingAttendee.ATTENDING)
            people = [row.person for row in meeting.attendees.select_related("person") if row.person.is_active]
            invited = add_attendees(copy, people)
        tell_invited(copy, invited, request.user)
        return Response(self.detail_answer(copy), status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="apply-template")
    def apply_template(self, request, *args, **kwargs):
        meeting = self.managed()
        template = serializers.PrimaryKeyRelatedField(queryset=MeetingTemplate.objects.filter(is_active=True)) \
            .run_validation(request.data.get("template"))
        apply_template(meeting, template, request.user)
        return Response(self.detail_answer(meeting))

    @action(detail=False, methods=["get"])
    def groups(self, request, *args, **kwargs):
        params = request.query_params
        level = params.get("level")
        if level not in dict(LEVELS):
            raise serializers.ValidationError({"level": ["Choose branch, presbytery or synod."]})
        branch = Branch.objects.filter(slug=params.get("branch", ""), is_active=True).first()
        presbytery = Presbytery.objects.filter(slug=params.get("presbytery", "")).first()
        return Response(invite_groups(level, branch, presbytery, leave_out=request.user))


# --- Helpers ----------------------------------------------------------------------------

def add_attendees(meeting, people):
    have = set(meeting.attendees.values_list("person_id", flat=True))
    new = [person for person in people if person.pk not in have]
    MeetingAttendee.objects.bulk_create([MeetingAttendee(meeting=meeting, person=person) for person in new])
    return new


def attendee_people(meeting):
    return [row.person for row in meeting.attendees.select_related("person")]


def when(meeting):
    return timezone.localtime(meeting.starts_at).strftime("%a %d %b, %H:%M")


def link_to(meeting):
    return f"/dashboard/meetings/{meeting.pk}"


def tell_invited(meeting, people, actor):
    if people and meeting.status == Meeting.SCHEDULED:
        notify(people, "meeting_invited", f"You're invited to {meeting.title} ({place_title(meeting)}) on {when(meeting)}",
               link_to(meeting), actor=actor)


# --- Meetings that repeat (T43) ---------------------------------------------------------

def lower_first(text):
    return text[:1].lower() + text[1:]


def tell_invited_series(meetings, people, actor):
    """One message for several meetings of a series: "You're invited to Session meeting (A1),
    every month on the first Tuesday: 12 meetings from Tue 05 Jan, 18:00"."""
    first = meetings[0]
    if people:
        notify(people, "meeting_invited",
               f"You're invited to {first.title} ({place_title(first)}), {lower_first(repeat_words(first))}: "
               f"{len(meetings)} meetings from {when(first)}", link_to(first), actor=actor)


def plan_series(values, people, template, repeat, actor):
    """Make one meeting for each date, each with the same people and checklist. Everyone is told
    once. Returns the first meeting."""
    starts, ends = values["starts_at"], values.get("ends_at")
    length = ends - starts if ends else None
    clock = timezone.localtime(starts)
    from .deliverables import tell_assigned_series
    with transaction.atomic():
        series = MeetingSeries.objects.create(rule=repeat["rule"], first_on=repeat["days"][0], created_by=actor)
        meetings = []
        for day in repeat["days"]:
            begins = at(day, clock)
            meeting = Meeting.objects.create(organiser=actor, series=series, **{
                **values, "starts_at": begins, "ends_at": begins + length if length else None})
            MeetingAttendee.objects.create(meeting=meeting, person=actor, response=MeetingAttendee.ATTENDING)
            add_attendees(meeting, people)
            meetings.append(meeting)
        work = []
        if template is not None:
            for meeting in meetings:
                work += apply_template(meeting, template, actor, tell=False)
    tell_invited_series(meetings, people, actor)
    tell_assigned_series(work, actor)
    return meetings[0]


def change_following(meeting, values, actor):
    """Change this meeting and the series' meetings after it. A new time of day applies to each;
    a new day moves them all, by the series' rule from the new day."""
    meetings = from_here(meeting)
    before = [{name: getattr(m, name) for name in CHANGES_TOLD} for m in meetings]
    old_start = timezone.localtime(meeting.starts_at)
    new_start = timezone.localtime(values.get("starts_at", meeting.starts_at))
    ends = values["ends_at"] if "ends_at" in values else meeting.ends_at
    length = ends - values.get("starts_at", meeting.starts_at) if ends else None
    moved = new_start.date() != old_start.date()
    series = meeting.series
    if moved:
        problem = recurrence.fits(series.rule, new_start.date())
        if problem:
            raise serializers.ValidationError({"starts_at": [problem]})
        days = recurrence.dates(series.rule, new_start.date(), count=len(meetings))
        if len(days) < len(meetings):
            raise serializers.ValidationError({"starts_at": ["The meetings would run for more than a year from this date."]})
    else:
        days = [local_day(m.starts_at) for m in meetings]
    with transaction.atomic():
        if moved:
            earlier = Meeting.objects.filter(series=series, starts_at__lt=meeting.starts_at).exists()
            if earlier:
                # The meetings from here on follow the rule from their new day.
                series = MeetingSeries.objects.create(rule=series.rule, first_on=days[0], created_by=actor)
            else:
                series.first_on = days[0]
                series.save(update_fields=["first_on"])
        timed = "starts_at" in values or "ends_at" in values
        for m, day in zip(meetings, days):
            for name in ("title", "venue", "online_link", "agenda"):
                if name in values:
                    setattr(m, name, values[name])
            if timed:
                m.starts_at = at(day, new_start)
                m.ends_at = m.starts_at + length if length else None
            m.series = series
            m.save()
    changed = [m for m, old in zip(meetings, before) if any(getattr(m, n) != old[n] for n in CHANGES_TOLD)]
    if changed:
        people = {p.pk: p for m in changed for p in attendee_people(m)}.values()
        first = changed[0]
        text = (f"{first.title} ({place_title(first)}) has changed: {when(first)}" if len(changed) == 1 else
                f"{first.title} ({place_title(first)}) has changed for {len(changed)} meetings, the first now {when(first)}")
        notify(people, "meeting_changed", text, link_to(first), actor=actor)


def cancel_following(meeting, actor):
    meetings = [m for m in from_here(meeting) if m.status == Meeting.SCHEDULED]
    if not meetings:
        return
    with transaction.atomic():
        Meeting.objects.filter(pk__in=[m.pk for m in meetings]).update(status=Meeting.CANCELLED, updated_at=timezone.now())
    people = {p.pk: p for m in meetings for p in attendee_people(m)}.values()
    first = meetings[0]
    text = (f"{first.title} on {when(first)} has been cancelled" if len(meetings) == 1 else
            f"{first.title} ({place_title(first)}) has been cancelled from {when(first)} on: {len(meetings)} meetings")
    notify(people, "meeting_cancelled", text, link_to(first), actor=actor)


def brief(person):
    return {"id": person.pk, "name": person_name(person), "branch": place(person.branch)}


def invite_groups(level, branch, presbytery, leave_out=None):
    """Ready-made groups for the attendee picker: e.g. "Session Clerks in Munali"."""
    people = members()
    usable = set(people.values_list("pk", flat=True))
    held = Appointment.objects.current().select_related("person__branch", "position")
    groups = []

    def group(key, label, rows):
        # Only people who can use the workspace: a suspended office holder would block the invitation.
        rows = sorted({p.pk: p for p in rows if p != leave_out and p.pk in usable}.values(), key=person_name)
        if rows:
            groups.append({"key": key, "label": label, "people": [brief(p) for p in rows]})

    if level == BRANCH and branch is not None:
        group("everyone", f"Everyone at {branch.name}", people.filter(branch=branch))
        group("office-bearers", f"Office bearers at {branch.name}", [a.person for a in held.filter(branch=branch)])
    elif level == PRESBYTERY and presbytery is not None:
        local = people.filter(branch__presbytery=presbytery)
        name = f"{presbytery.name} Presbytery"
        group("office-bearers", f"{name} office bearers", [a.person for a in held.filter(presbytery=presbytery)])
        group("ministers", f"Ministers in {name}", local.filter(role=scopes.MINISTER_ROLE))
        for position in Position.objects.filter(is_active=True, level=BRANCH):
            group(f"position-{position.name}", f"{position.name}s in {name}",
                  [a.person for a in held.filter(position=position, branch__presbytery=presbytery)])
        group("everyone", f"Everyone in {name}", local)
    elif level == SYNOD:
        group("office-bearers", "Synod office bearers", [a.person for a in held.filter(position__level=SYNOD)])
        group("presbytery-office-bearers", "Presbytery office bearers",
              [a.person for a in held.filter(position__level=PRESBYTERY)])
        group("ministers", "All ministers", people.filter(role=scopes.MINISTER_ROLE))
        for position in Position.objects.filter(is_active=True, level=BRANCH):
            group(f"position-{position.name}", f"All {position.name}s", [a.person for a in held.filter(position=position)])
    return groups


# --- The phone calendar feed (A7) -----------------------------------------------------

def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


class CalendarFeedView(APIView):
    """Make (or replace) my private calendar address. The secret is shown once."""
    permission_classes = [IsWorkspaceMember]

    def post(self, request):
        token = secrets.token_urlsafe(32)
        CalendarFeed.objects.update_or_create(person=request.user, defaults={"token_hash": _hash(token)})
        return Response({"token": token}, status=status.HTTP_201_CREATED)

    def delete(self, request):
        CalendarFeed.objects.filter(person=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def _ics_text(value):
    return (value or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n") \
        .replace("\n", "\\n")


def _ics_time(moment):
    return moment.astimezone(dt_timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _fold(line):
    """iCalendar lines are at most 75 bytes; longer ones continue on the next line."""
    out, data = [], line.encode()
    while len(data) > 75:
        cut = 75
        while cut > 0 and (data[cut] & 0xC0) == 0x80:
            cut -= 1
        out.append(data[:cut].decode())
        data = b" " + data[cut:]
    out.append(data.decode())
    return "\r\n".join(out)


def calendar_feed(request, token):
    if len(token) > 64:
        raise Http404
    feed = CalendarFeed.objects.select_related("person").filter(token_hash=_hash(token)).first()
    if feed is None or not feed.person.is_active or not scopes.is_member(feed.person):
        raise Http404
    since = timezone.now() - timedelta(days=60)
    meetings = (Meeting.objects.filter(attendees__person=feed.person, starts_at__gte=since)
                .select_related("branch", "presbytery").distinct())
    stamp = _ics_time(timezone.now())
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UPCZ//Shared workspace//EN", "CALSCALE:GREGORIAN",
             "X-WR-CALNAME:UPCZ meetings"]
    for m in meetings:
        location = ", ".join(filter(None, [m.venue, m.online_link]))
        lines += [
            "BEGIN:VEVENT", f"UID:upcz-meeting-{m.pk}@upcz", f"DTSTAMP:{stamp}",
            f"DTSTART:{_ics_time(m.starts_at)}", f"DTEND:{_ics_time(m.ends_at or m.starts_at + DEFAULT_LENGTH)}",
            f"SUMMARY:{_ics_text(m.title)}", f"DESCRIPTION:{_ics_text(place_title(m) + chr(10) + (m.agenda or ''))}",
            f"LOCATION:{_ics_text(location)}",
            f"STATUS:{'CANCELLED' if m.status == Meeting.CANCELLED else 'CONFIRMED'}", "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")
    body = "\r\n".join(_fold(line) for line in lines) + "\r\n"
    response = HttpResponse(body, content_type="text/calendar; charset=utf-8")
    response["Cache-Control"] = "private, no-store"
    return response
