"""Meetings that repeat (T43): the dates of a series, and how a rule reads.

A rule is anchored on the first meeting's date: "monthly_nth" on 6 January 2027 (a Tuesday)
means the first Tuesday of every month. Each date becomes its own meeting, so every meeting
in a series keeps its own people, answers, attendance, checklist and documents."""
import calendar
from datetime import date, timedelta

WEEKLY, FORTNIGHTLY = "weekly", "fortnightly"
MONTHLY_NTH, MONTHLY_LAST, MONTHLY_DAY = "monthly_nth", "monthly_last", "monthly_day"
QUARTERLY_NTH, QUARTERLY_LAST = "quarterly_nth", "quarterly_last"
RULES = [
    (WEEKLY, "Every week"), (FORTNIGHTLY, "Every two weeks"),
    (MONTHLY_NTH, "Every month on the same weekday"), (MONTHLY_LAST, "Every month on the last weekday"),
    (MONTHLY_DAY, "Every month on the same date"),
    (QUARTERLY_NTH, "Every three months on the same weekday"),
    (QUARTERLY_LAST, "Every three months on the last weekday"),
]
MOST = 52                       # meetings in one series
LONGEST = timedelta(days=366)   # from the first meeting to the last

ORDINALS = {1: "first", 2: "second", 3: "third", 4: "fourth"}
WEEKDAYS = list(calendar.day_name)


def nth_of(day):
    """1 for the first Tuesday of its month, 2 for the second, and so on."""
    return (day.day - 1) // 7 + 1


def is_last(day):
    return day.day + 7 > calendar.monthrange(day.year, day.month)[1]


def fits(rule, first):
    """Why `rule` can't start on `first`, or None."""
    if rule not in dict(RULES):
        return "Choose how often the meeting repeats."
    if rule in (MONTHLY_NTH, QUARTERLY_NTH) and nth_of(first) > 4:
        return f"There isn't a fifth {WEEKDAYS[first.weekday()]} every month. Choose the last {WEEKDAYS[first.weekday()]} instead."
    if rule in (MONTHLY_LAST, QUARTERLY_LAST) and not is_last(first):
        return f"This date isn't the last {WEEKDAYS[first.weekday()]} of its month."
    if rule == MONTHLY_DAY and first.day > 28:
        return "Not every month has this date. Choose a weekday instead, such as the last Friday."
    return None


def _in_month(year, month, weekday, nth):
    """The `nth` `weekday` of a month; nth -1 is the last one."""
    days = [d for d in range(1, calendar.monthrange(year, month)[1] + 1) if date(year, month, d).weekday() == weekday]
    return date(year, month, days[-1] if nth == -1 else days[nth - 1])


def _month_after(first, months):
    index = first.year * 12 + first.month - 1 + months
    return index // 12, index % 12 + 1


def dates(rule, first, *, count=None, until=None):
    """The meeting dates, `first` included: `count` of them, or up to and including `until`.
    Never more than MOST, nor further than LONGEST from the first."""
    last = first + LONGEST
    if until is not None:
        last = min(last, until)
    wanted = min(count or MOST, MOST)
    found, step = [], 0
    while len(found) < wanted:
        if rule in (WEEKLY, FORTNIGHTLY):
            day = first + timedelta(weeks=step * (1 if rule == WEEKLY else 2))
        else:
            months = step * (3 if rule in (QUARTERLY_NTH, QUARTERLY_LAST) else 1)
            year, month = _month_after(first, months)
            if rule == MONTHLY_DAY:
                day = date(year, month, first.day)
            else:
                nth = -1 if rule in (MONTHLY_LAST, QUARTERLY_LAST) else nth_of(first)
                day = _in_month(year, month, first.weekday(), nth)
        if day > last:
            break
        found.append(day)
        step += 1
    return found


def words(rule, first):
    """How the rule reads: "Every month on the first Tuesday"."""
    weekday = WEEKDAYS[first.weekday()]
    if rule == WEEKLY:
        return f"Every {weekday}"
    if rule == FORTNIGHTLY:
        return f"Every two weeks on {weekday}"
    if rule == MONTHLY_DAY:
        return f"Every month on the {ordinal_day(first.day)}"
    every = "Every three months" if rule in (QUARTERLY_NTH, QUARTERLY_LAST) else "Every month"
    which = "last" if rule in (MONTHLY_LAST, QUARTERLY_LAST) else ORDINALS.get(nth_of(first), "")
    return f"{every} on the {which} {weekday}"


def ordinal_day(n):
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


def choices(first):
    """The rules on offer for a first date, as the dashboard's form lists them."""
    return [{"value": rule, "label": words(rule, first)} for rule, _ in RULES if fits(rule, first) is None]
