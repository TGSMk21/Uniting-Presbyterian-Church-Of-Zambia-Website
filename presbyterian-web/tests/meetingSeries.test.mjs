// Meetings that repeat (T43): the dashboard's rules must match the server's
// (backend/church_erp/workspace/recurrence.py and tests/test_series.py).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { meetingFromForm, repeatChoices, repeatFromForm, repeatWords, seriesDates, seriesPreview }
  from "../Utilities/meetings.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function form(values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

const TUESDAY = "2027-01-05";       // the first Tuesday of January 2027
const GOOD = { title: "Session meeting", place: "branch:kabwata", date: TUESDAY, start: "18:00", end: "20:00" };

test("the choices for a date read as the server writes them", () => {
  assert.deepEqual(repeatChoices(TUESDAY).map((c) => c.label), [
    "Every Tuesday", "Every two weeks on Tuesday", "Every month on the first Tuesday", "Every month on the 5th",
    "Every three months on the first Tuesday"]);
  const lastFriday = repeatChoices("2027-02-26").map((c) => c.label);
  assert.ok(lastFriday.includes("Every month on the fourth Friday"));
  assert.ok(lastFriday.includes("Every month on the last Friday"));
  assert.ok(lastFriday.includes("Every month on the 26th"));
  // A fifth Friday that is also the 29th: only "last" works.
  assert.deepEqual(repeatChoices("2027-01-29").map((c) => c.value),
    ["weekly", "fortnightly", "monthly_last", "quarterly_last"]);
  assert.equal(repeatWords("monthly_day", "2027-01-22"), "Every month on the 22nd");
  assert.equal(repeatWords("monthly_day", "2027-01-11"), "Every month on the 11th");
  assert.deepEqual(repeatChoices(""), []);
  assert.deepEqual(repeatChoices("2027-02-30"), []);
});

test("the dates match the server's", () => {
  assert.deepEqual(seriesDates("weekly", TUESDAY, { count: 3 }), ["2027-01-05", "2027-01-12", "2027-01-19"]);
  assert.deepEqual(seriesDates("fortnightly", TUESDAY, { count: 3 }), ["2027-01-05", "2027-01-19", "2027-02-02"]);
  assert.deepEqual(seriesDates("monthly_nth", TUESDAY, { count: 4 }),
    ["2027-01-05", "2027-02-02", "2027-03-02", "2027-04-06"]);
  assert.deepEqual(seriesDates("monthly_nth", "2027-01-17", { count: 3 }), ["2027-01-17", "2027-02-21", "2027-03-21"]);
  assert.deepEqual(seriesDates("monthly_last", "2027-01-29", { count: 3 }), ["2027-01-29", "2027-02-26", "2027-03-26"]);
  assert.deepEqual(seriesDates("quarterly_nth", TUESDAY, { count: 4 }),
    ["2027-01-05", "2027-04-06", "2027-07-06", "2027-10-05"]);
  assert.deepEqual(seriesDates("quarterly_last", "2027-01-29", { count: 2 }), ["2027-01-29", "2027-04-30"]);
  assert.deepEqual(seriesDates("monthly_day", "2027-11-15", { count: 3 }), ["2027-11-15", "2027-12-15", "2028-01-15"]);
  assert.equal(seriesDates("weekly", TUESDAY, { until: "2027-01-19" }).at(-1), "2027-01-19");
  assert.equal(seriesDates("weekly", TUESDAY, { count: 200 }).length, 52);
  const monthly = seriesDates("monthly_nth", TUESDAY, { until: "2030-01-01" });
  assert.deepEqual([monthly.length, monthly.at(-1)], [13, "2028-01-04"]);
  assert.deepEqual(seriesDates("monthly_last", TUESDAY, { count: 3 }), []);
});

test("the preview lists the dates, shortened when there are many", () => {
  assert.equal(seriesPreview(seriesDates("monthly_nth", TUESDAY, { count: 4 })),
    "4 meetings: Tue 5 Jan, Tue 2 Feb, Tue 2 Mar and Tue 6 Apr 2027");
  assert.equal(seriesPreview(seriesDates("weekly", TUESDAY, { count: 2 })), "2 meetings: Tue 5 Jan and Tue 12 Jan 2027");
  assert.equal(seriesPreview(seriesDates("monthly_nth", TUESDAY, { count: 12 })),
    "12 meetings: Tue 5 Jan, Tue 2 Feb, … and Tue 7 Dec 2027");
  assert.equal(seriesPreview([TUESDAY]), "");
});

test("a repeating meeting's form becomes the API's repeat", () => {
  assert.deepEqual(meetingFromForm(form({ ...GOOD, repeat: "monthly_nth", ends: "count", count: "12" })).body.repeat,
    { rule: "monthly_nth", count: 12 });
  assert.deepEqual(meetingFromForm(form({ ...GOOD, repeat: "weekly", ends: "until", until: "2027-03-30" })).body.repeat,
    { rule: "weekly", until: "2027-03-30" });
  assert.equal("repeat" in meetingFromForm(form({ ...GOOD, repeat: "" })).body, false);
});

test("wrong repeats are explained in plain words", () => {
  const error = (values) => repeatFromForm(form(values), TUESDAY).error;
  assert.equal(error({ repeat: "monthly_last", count: "3" }), "Please choose how often the meeting repeats.");
  assert.equal(error({ repeat: "daily", count: "3" }), "Please choose how often the meeting repeats.");
  assert.equal(error({ repeat: "weekly", count: "1" }), "Choose between 2 and 52 meetings.");
  assert.equal(error({ repeat: "weekly", count: "53" }), "Choose between 2 and 52 meetings.");
  assert.equal(error({ repeat: "weekly", count: "2.5" }), "Choose between 2 and 52 meetings.");
  assert.equal(error({ repeat: "weekly", ends: "until", until: "" }), "Please choose the date of the last meeting.");
  assert.equal(error({ repeat: "weekly", ends: "until", until: TUESDAY }), "The last meeting must be after the first.");
  assert.equal(error({ repeat: "monthly_nth", ends: "until", until: "2027-01-20" }),
    "There's only one meeting before that date. Choose a later last date.");
  assert.equal(meetingFromForm(form({ ...GOOD, repeat: "weekly", count: "0" })).error, "Choose between 2 and 52 meetings.");
});

test("a change says which meetings it covers", () => {
  assert.equal(meetingFromForm(form(GOOD), { editing: true }).body.scope, "this");
  assert.equal(meetingFromForm(form({ ...GOOD, scope: "following" }), { editing: true }).body.scope, "following");
  assert.equal(meetingFromForm(form({ ...GOOD, scope: "everything" }), { editing: true }).body.scope, "this");
  assert.equal("repeat" in meetingFromForm(form({ ...GOOD, repeat: "weekly", count: "3" }), { editing: true }).body, false);
});

test("the pages offer repeating, and this one or the ones after it", () => {
  const meetingForm = read("components/WorkspaceComponents/meeting-form.js");
  for (const words of ['name="repeat"', "Does not repeat", 'name="ends"', 'name="count"', 'name="until"',
    'name="scope"', "Only this meeting", "Change which meetings?"]) {
    assert.ok(meetingForm.includes(words), words);
  }
  const panel = read("components/WorkspaceComponents/meeting-panel.js");
  assert.match(panel, /cancelMeeting\(meeting\.id, "following"\)/);
  assert.match(panel, /Give the same answer for/);
  assert.match(panel, /It repeats: \$\{inSentence\(meeting\.series\.words\)\}/);
  assert.doesNotMatch(panel, /series\.words\.toLowerCase\(\)/);
  assert.match(panel, /Invite them to \{afterIt\(later\)\} too/);
  const actions = read("app/dashboard/workspace-actions.js");
  assert.match(actions, /scope: scopeOf\(scope\)/);
  const page = read("app/dashboard/(staff)/meetings/[id]/page.js");
  assert.match(page, /Meeting \{meeting\.series\.number\} of \{meeting\.series\.total\}/);
  assert.match(read("app/dashboard/(staff)/meetings/page.js"), /meeting\.repeats/);
});
