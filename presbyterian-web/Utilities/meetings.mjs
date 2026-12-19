// Meetings and the calendar (AGENT_EXECUTION_PLAN.md, Task 8.3): plain helpers for the
// pages. Zambia keeps UTC+2 all year, so a date and time typed in the form are sent with
// "+02:00". The API decides who may plan, see and change a meeting.
import { SYNOD_NAME } from "./workspace.mjs";

const TIME_ZONE = "Africa/Lusaka";
const OFFSET = "+02:00";
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const RESPONSES = { pending: "No reply yet", attending: "Attending", apologies: "Sending apologies" };

export function zambiaTime(date, time) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ""));
  const clock = /^(\d{2}):(\d{2})$/.exec(String(time ?? ""));
  if (!day || !clock) return null;
  const [y, m, d] = day.slice(1).map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  if (Number(clock[1]) > 23 || Number(clock[2]) > 59) return null;
  return `${date}T${time}:00${OFFSET}`;
}

function parts(iso, options) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...options }).format(new Date(iso));
}

export function dayKey(iso) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(iso));
}

function clockOf(iso) {
  return parts(iso, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function meetingWhen(meeting) {
  const day = parts(meeting.starts_at, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  const start = clockOf(meeting.starts_at);
  return meeting.ends_at ? `${day}, ${start} to ${clockOf(meeting.ends_at)}` : `${day}, ${start}`;
}

export function formValues(meeting) {
  return {
    date: dayKey(meeting.starts_at),
    start: clockOf(meeting.starts_at),
    end: meeting.ends_at ? clockOf(meeting.ends_at) : "",
  };
}

// The places someone may plan meetings for (from /workspace/me/ "organise").
export function placeOptions(organise) {
  if (!organise) return [];
  return [
    ...(organise.branches || []).map((b) => ({ value: `branch:${b.slug}`, label: b.name, level: "branch" })),
    ...(organise.presbyteries || []).map((p) => ({ value: `presbytery:${p.slug}`, label: `${p.name} Presbytery`,
      level: "presbytery" })),
    ...(organise.synod ? [{ value: "synod", label: SYNOD_NAME, level: "synod" }] : []),
  ];
}

export function parsePlace(value) {
  const text = String(value ?? "");
  if (text === "synod") return { level: "synod" };
  const [level, slug] = text.split(":");
  if (!SLUG.test(slug ?? "")) return null;
  if (level === "branch") return { level, branch: slug };
  if (level === "presbytery") return { level, presbytery: slug };
  return null;
}

function ids(value) {
  let list;
  try {
    list = JSON.parse(String(value ?? "[]"));
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 200);
}

export function meetingFromForm(formData, { editing = false } = {}) {
  const text = (name, max) => String(formData.get(name) ?? "").trim().slice(0, max);
  const title = text("title", 200);
  if (!title) return { error: "Please give the meeting a name." };
  const where = editing ? null : parsePlace(formData.get("place"));
  if (!editing && !where) return { error: "Please choose who the meeting is for." };
  const date = text("date", 10);
  const startsAt = zambiaTime(date, text("start", 5));
  if (!startsAt) return { error: "Please choose the date and starting time." };
  const end = text("end", 5);
  const endsAt = end ? zambiaTime(date, end) : null;
  if (end && (!endsAt || endsAt <= startsAt)) return { error: "The meeting must end after it starts." };
  const onlineLink = text("online_link", 200);
  if (onlineLink && !/^https:\/\/[^\s]+$/i.test(onlineLink)) {
    return { error: "Use the video call's full address, starting with https://" };
  }
  const body = {
    title, starts_at: startsAt, ends_at: endsAt, venue: text("venue", 200), online_link: onlineLink,
    agenda: text("agenda", 4000),
  };
  if (editing) return { body: { ...body, scope: formData.get("scope") === "following" ? "following" : "this" } };
  const { repeat, error: repeatError } = repeatFromForm(formData, date);
  if (repeatError) return { error: repeatError };
  const template = String(formData.get("template") ?? "");
  return {
    body: {
      title, ...where, ...body, attendees: ids(formData.get("attendees")),
      ...(/^[1-9][0-9]{0,9}$/.test(template) && { template: Number(template) }),
      ...(repeat && { repeat }),
    },
  };
}

// Months, as { year, month } with month 1 to 12.
export function parseMonth(value, now = new Date()) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value ?? ""));
  if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) return { year: Number(match[1]), month: Number(match[2]) };
  const [year, month] = dayKey(now).split("-").map(Number);
  return { year, month };
}

export function shiftMonth({ year, month }, by) {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

const pad = (n) => String(n).padStart(2, "0");
const iso = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

export function monthKey({ year, month }) {
  return `${year}-${pad(month)}`;
}

export function monthRange({ year, month }) {
  return { from: iso(new Date(Date.UTC(year, month - 1, 1))), to: iso(new Date(Date.UTC(year, month, 0))) };
}

export function monthTitle({ year, month }) {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

// Whole weeks, Monday first, covering the month.
export function monthGrid({ year, month }) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const last = new Date(Date.UTC(year, month, 0));
  const weeks = [];
  for (const day = new Date(start); day <= last || weeks.at(-1)?.length < 7; day.setUTCDate(day.getUTCDate() + 1)) {
    if (!weeks.length || weeks.at(-1).length === 7) weeks.push([]);
    weeks.at(-1).push({ key: iso(day), day: day.getUTCDate(), inMonth: day.getUTCMonth() === month - 1 });
  }
  return weeks;
}

export function groupByDay(meetings) {
  const groups = [];
  for (const meeting of meetings || []) {
    const key = dayKey(meeting.starts_at);
    if (groups.at(-1)?.key !== key) {
      const label = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
        .format(new Date(`${key}T12:00:00Z`)).replace(",", "");
      groups.push({ key, label, meetings: [] });
    }
    groups.at(-1).meetings.push(meeting);
  }
  return groups;
}

export function attendeeCounts(attendees) {
  const counts = { attending: 0, apologies: 0, pending: 0 };
  for (const row of attendees || []) if (row.response in counts) counts[row.response] += 1;
  return counts;
}

// --- Meetings that repeat (T43) ---------------------------------------------------------
// The same rules as the server's workspace/recurrence.py, so the form offers only what the
// server accepts and can show the dates before saving. Days are "YYYY-MM-DD" strings.

export const MOST_IN_SERIES = 52;
const LONGEST_DAYS = 366;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const ORDINALS = { 1: "first", 2: "second", 3: "third", 4: "fourth" };
const RULE_ORDER = ["weekly", "fortnightly", "monthly_nth", "monthly_last", "monthly_day", "quarterly_nth", "quarterly_last"];

function toDay(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? ""));
  if (!match) return null;
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return day.getUTCDate() === Number(match[3]) ? day : null;
}

const weekdayOf = (day) => (day.getUTCDay() + 6) % 7;     // Monday 0
const daysIn = (year, month) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
const nthOf = (day) => Math.floor((day.getUTCDate() - 1) / 7) + 1;
const isLast = (day) => day.getUTCDate() + 7 > daysIn(day.getUTCFullYear(), day.getUTCMonth());

function ordinalDay(n) {
  const suffix = n % 100 >= 10 && n % 100 <= 20 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

function fits(rule, day) {
  if (!RULE_ORDER.includes(rule)) return false;
  if ((rule === "monthly_nth" || rule === "quarterly_nth") && nthOf(day) > 4) return false;
  if ((rule === "monthly_last" || rule === "quarterly_last") && !isLast(day)) return false;
  if (rule === "monthly_day" && day.getUTCDate() > 28) return false;
  return true;
}

export function repeatWords(rule, firstDay) {
  const day = toDay(firstDay);
  if (!day) return "";
  const weekday = WEEKDAYS[weekdayOf(day)];
  if (rule === "weekly") return `Every ${weekday}`;
  if (rule === "fortnightly") return `Every two weeks on ${weekday}`;
  if (rule === "monthly_day") return `Every month on the ${ordinalDay(day.getUTCDate())}`;
  const every = rule.startsWith("quarterly") ? "Every three months" : "Every month";
  const which = rule.endsWith("_last") ? "last" : ORDINALS[nthOf(day)];
  return `${every} on the ${which} ${weekday}`;
}

// The ways a meeting on this date can repeat, for the form's list.
export function repeatChoices(firstDay) {
  const day = toDay(firstDay);
  if (!day) return [];
  return RULE_ORDER.filter((rule) => fits(rule, day)).map((rule) => ({ value: rule, label: repeatWords(rule, firstDay) }));
}

function nthWeekday(year, month, weekday, nth) {
  const days = [];
  for (let d = 1; d <= daysIn(year, month); d += 1) {
    if (weekdayOf(new Date(Date.UTC(year, month, d))) === weekday) days.push(d);
  }
  return new Date(Date.UTC(year, month, nth === -1 ? days.at(-1) : days[nth - 1]));
}

// The meeting dates, the first included, as "YYYY-MM-DD".
export function seriesDates(rule, firstDay, { count = null, until = null } = {}) {
  const first = toDay(firstDay);
  if (!first || !fits(rule, first)) return [];
  let last = new Date(first.getTime() + LONGEST_DAYS * 86400000);
  const untilDay = until ? toDay(until) : null;
  if (untilDay && untilDay < last) last = untilDay;
  const wanted = Math.min(count || MOST_IN_SERIES, MOST_IN_SERIES);
  const found = [];
  for (let step = 0; found.length < wanted; step += 1) {
    let day;
    if (rule === "weekly" || rule === "fortnightly") {
      day = new Date(first.getTime() + step * (rule === "weekly" ? 7 : 14) * 86400000);
    } else {
      const index = first.getUTCFullYear() * 12 + first.getUTCMonth() + step * (rule.startsWith("quarterly") ? 3 : 1);
      const year = Math.floor(index / 12);
      const month = index % 12;
      day = rule === "monthly_day" ? new Date(Date.UTC(year, month, first.getUTCDate()))
        : nthWeekday(year, month, weekdayOf(first), rule.endsWith("_last") ? -1 : nthOf(first));
    }
    if (day > last) break;
    found.push(iso(day));
  }
  return found;
}

// "4 meetings: Tue 5 Jan, Tue 2 Feb, Tue 2 Mar and Tue 6 Apr 2027", shortened in the middle.
export function seriesPreview(days) {
  if (days.length < 2) return "";
  const label = (key, year) => new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", ...(year && { year: "numeric" }), timeZone: "UTC",
  }).format(new Date(`${key}T12:00:00Z`)).replace(",", "");
  const shown = days.length <= 4 ? days : [days[0], days[1], "…", days.at(-1)];
  const parts = shown.map((key, i) => (key === "…" ? key : label(key, i === shown.length - 1)));
  const list = parts.length === 2 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `${days.length} meetings: ${list}`;
}

// The form's repeat fields, as the API's "repeat", or an error. null when it doesn't repeat.
export function repeatFromForm(formData, firstDay) {
  const rule = String(formData.get("repeat") ?? "");
  if (!rule) return { repeat: null };
  const day = toDay(firstDay);
  if (!day || !fits(rule, day)) return { error: "Please choose how often the meeting repeats." };
  if (String(formData.get("ends") ?? "count") === "until") {
    const until = String(formData.get("until") ?? "");
    if (!toDay(until)) return { error: "Please choose the date of the last meeting." };
    if (until <= firstDay) return { error: "The last meeting must be after the first." };
    if (seriesDates(rule, firstDay, { until }).length < 2) {
      return { error: "There's only one meeting before that date. Choose a later last date." };
    }
    return { repeat: { rule, until } };
  }
  const count = Number(String(formData.get("count") ?? "").trim());
  if (!Number.isInteger(count) || count < 2 || count > MOST_IN_SERIES) {
    return { error: `Choose between 2 and ${MOST_IN_SERIES} meetings.` };
  }
  return { repeat: { rule, count } };
}
