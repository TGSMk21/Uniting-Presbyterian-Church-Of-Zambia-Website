import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dayAria, dotsFor, eventLabel, eventsOnDate, formatTime, monthGrid, pastEvents,
  sortRecentFirst, splitEvents, todayIso, upcoming,
} from "../src/lib/events.js";
import { eventsResource } from "../src/lib/resources.js";

const EVENTS = {
  branch: { slug: "chilanga", name: "Chilanga" },
  events: [
    { id: 1, title: "Past fair", date: "2026-11-10", start_time: "14:00:00", end_time: "16:00:00", location: "Hall", details: "d", photos: [] },
    { id: 2, title: "Today service", date: "2026-11-18", start_time: "10:00:00", end_time: "12:00:00", location: "Church", details: "d", photos: [] },
    { id: 3, title: "Today later", date: "2026-11-18", start_time: "14:00:00", end_time: "15:00:00", location: "Hall", details: "d", photos: [] },
    { id: 4, title: "Next Sunday", date: "2026-11-24", start_time: "10:00:00", end_time: "12:00:00", location: "Church", details: "d", photos: [] },
  ],
};

const TODAY = "2026-11-18";

test("eventsResource: key, path and validate (wrong branch refused)", () => {
  const r = eventsResource("chilanga");
  assert.equal(r.key, "events.chilanga");
  assert.equal(r.path, "/app/events/?branch=chilanga");
  assert.equal(r.maxAgeMs, 15 * 60_000);
  assert.equal(r.validate(EVENTS), true);
  assert.equal(r.validate({ ...EVENTS, branch: { slug: "kanyama", name: "Kanyama" } }), false);
  assert.equal(r.validate({ branch: { slug: "chilanga" } }), false);
});

test("most recent first: date descending, then start time descending", () => {
  const sorted = sortRecentFirst(EVENTS.events);
  assert.deepEqual(sorted.map((e) => e.title), ["Next Sunday", "Today later", "Today service", "Past fair"]);
  assert.deepEqual(EVENTS.events.map((e) => e.id), [1, 2, 3, 4]);
});

test("labels: Today, Tomorrow, Yesterday, or the full date (with year when not this year)", () => {
  assert.equal(eventLabel(EVENTS.events[1], TODAY), "Today");
  assert.equal(eventLabel({ date: "2026-11-19" }, TODAY), "Tomorrow");
  assert.equal(eventLabel({ date: "2026-11-17" }, TODAY), "Yesterday");
  assert.equal(eventLabel(EVENTS.events[0], TODAY), "Tuesday 10 November");
  assert.equal(eventLabel({ date: "2025-11-10" }, TODAY), "Monday 10 November 2025");
  assert.equal(eventLabel(EVENTS.events[3], TODAY), "Tuesday 24 November");
  assert.equal(eventLabel({ date: "2027-01-10" }, TODAY), "Sunday 10 January 2027");
});

test("splitEvents orders upcoming soonest-first and past most-recent-first, breaking ties by start_time", () => {
  const mixed = [
    { id: 10, title: "Far future", date: "2026-12-20", start_time: "09:00:00" },
    { id: 11, title: "Past early", date: "2026-11-10", start_time: "08:00:00" },
    { id: 12, title: "Today afternoon", date: "2026-11-18", start_time: "14:00:00" },
    { id: 13, title: "Past late", date: "2026-11-10", start_time: "16:00:00" },
    { id: 14, title: "Today morning", date: "2026-11-18", start_time: "09:00:00" },
    { id: 15, title: "Older past", date: "2026-10-01", start_time: "10:00:00" },
    { id: 16, title: "Next week", date: "2026-11-24", start_time: "10:00:00" },
  ];
  const { upcoming: up, past } = splitEvents(mixed, TODAY);
  assert.deepEqual(up.map((e) => e.id), [14, 12, 16, 10]);
  assert.deepEqual(past.map((e) => e.id), [13, 11, 15]);
  // input not mutated
  assert.deepEqual(mixed.map((e) => e.id), [10, 11, 12, 13, 14, 15, 16]);
});

test("dayAria describes all four calendar day variants in plain words", () => {
  assert.equal(dayAria("2026-11-22", undefined), "Sunday 22 November");
  assert.equal(dayAria("2026-11-22", { event: true }), "Sunday 22 November, events");
  assert.equal(dayAria("2026-11-22", { sermon: true }), "Sunday 22 November, sermon");
  assert.equal(dayAria("2026-11-22", { event: true, sermon: true }), "Sunday 22 November, events and a sermon");
});

test("upcoming and past split at today; eventsOnDate filters", () => {
  assert.deepEqual(upcoming(EVENTS.events, TODAY).map((e) => e.id), [2, 3, 4]);
  assert.deepEqual(pastEvents(EVENTS.events, TODAY).map((e) => e.id), [1]);
  assert.deepEqual(eventsOnDate(EVENTS.events, TODAY).map((e) => e.id), [2, 3]);
});

test("todayIso is the phone's local date", () => {
  assert.match(todayIso(new Date(2026, 10, 18, 23, 30)), /^2026-11-18$/);
});

test("monthGrid is Monday-first, six weeks, November 2026 starts on a Sunday", () => {
  const weeks = monthGrid(2026, 10);
  assert.equal(weeks.length, 6);
  assert.equal(weeks[0].length, 7);
  assert.equal(weeks[0][0].iso, "2026-10-26");
  assert.equal(weeks[0][0].inMonth, false);
  assert.equal(weeks[0][6].iso, "2026-11-01");
  assert.equal(weeks[0][6].inMonth, true);
  const all = weeks.flat();
  assert.equal(all.filter((c) => c.inMonth).length, 30);
  assert.ok(all.some((c) => c.iso === "2026-11-18" && c.inMonth));
});

test("dotsFor marks event days, sermon days and added events", () => {
  const dots = dotsFor({
    events: EVENTS.events,
    sermons: [{ preached_at: "2026-11-18T10:00:00Z" }, { preached_at: "2026-11-01T09:00:00Z" }],
    added: ["2"],
  });
  assert.deepEqual(dots["2026-11-18"], { event: true, added: true, sermon: true });
  assert.deepEqual(dots["2026-11-10"], { event: true, added: false });
  assert.deepEqual(dots["2026-11-01"], { sermon: true });
  assert.equal(dots["2026-11-24"].added, false);
});

test("formatTime trims seconds", () => {
  assert.equal(formatTime("14:00:00"), "14:00");
  assert.equal(formatTime("09:30"), "09:30");
  assert.equal(formatTime(""), "");
});

test("formatDuration reads YouTube's lengths in plain words", async () => {
  const { formatDuration } = await import("../src/lib/events.js");
  assert.equal(formatDuration("PT1H2M3S"), "1 h 2 min");
  assert.equal(formatDuration("PT31M10S"), "31 min");
  assert.equal(formatDuration("PT2H"), "2 h");
  assert.equal(formatDuration("PT45S"), "Under 1 min");
  assert.equal(formatDuration(""), "");
  assert.equal(formatDuration("PT"), "");
  assert.equal(formatDuration("soon"), "");
  assert.equal(formatDuration(undefined), "");
});
