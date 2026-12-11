// One date and time format across website, dashboard and email: en-GB, 24-hour, Africa/Lusaka
// (T13, Part F / U-12). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { longDate, shortDate, time, timeRange } from "../Utilities/dates.mjs";

test("longDate formats en-GB in Lusaka time and omits the current year only", () => {
  const now = new Date("2026-06-15T10:00:00Z");
  assert.equal(longDate("2026-12-17", now), "Thursday 17 December");
  assert.equal(longDate("2027-01-03", now), "Sunday 3 January 2027");
  assert.equal(longDate("2025-11-08", now), "Saturday 8 November 2025");
  // Instant near midnight UTC is already the next day in Lusaka (UTC+2).
  assert.equal(longDate("2026-12-16T22:30:00Z", now), "Thursday 17 December");
  assert.equal(longDate(""), "");
});

test("shortDate formats day and short month in en-GB", () => {
  assert.equal(shortDate("2026-12-17"), "17 Dec");
  assert.equal(shortDate("2026-01-05"), "5 Jan");
  assert.equal(shortDate("2026-12-16T22:30:00Z"), "17 Dec");
  assert.equal(shortDate(null), "");
});

test("time formats 24-hour HH:MM with no AM/PM", () => {
  assert.equal(time("09:00:00"), "09:00");
  assert.equal(time("16:30:00"), "16:30");
  assert.equal(time("00:05"), "00:05");
  assert.equal(time(new Date("2026-12-17T07:00:00Z")), "09:00");
  assert.equal(time(""), "");
});

test("timeRange joins start and end with 'to', or returns start alone when end is missing", () => {
  assert.equal(timeRange("09:00:00", "11:00:00"), "09:00 to 11:00");
  assert.equal(timeRange("09:00", "12:30"), "09:00 to 12:30");
  assert.equal(timeRange("09:00:00", ""), "09:00");
  assert.equal(timeRange("09:00:00", null), "09:00");
  assert.equal(timeRange("", ""), "");
});
