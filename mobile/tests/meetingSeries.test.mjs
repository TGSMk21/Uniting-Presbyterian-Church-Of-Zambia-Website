// Meetings that repeat (T43), in the staff part of the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterIt, answerBody, seriesLine } from "../src/lib/workspace.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const SERIES = { id: 4, words: "Every month on the first Tuesday", number: 2, total: 12, following: 10,
  next: { id: 31, starts_at: "2027-03-02T16:00:00Z" } };

test("a repeating meeting says how it repeats and where it sits", () => {
  assert.equal(seriesLine(SERIES), "Every month on the first Tuesday. Meeting 2 of 12.");
  assert.equal(seriesLine({ ...SERIES, number: 1, total: 1 }), "Every month on the first Tuesday.");
  assert.equal(seriesLine(null), "");
  assert.equal(afterIt(1), "the one after it");
  assert.equal(afterIt(10), "the 10 after it");
});

test("the same answer goes to the rest only when asked and when there are more", () => {
  assert.deepEqual(answerBody("apologies", { series: SERIES }, true), { response: "apologies", scope: "following" });
  assert.deepEqual(answerBody("apologies", { series: SERIES }, false), { response: "apologies", scope: "this" });
  assert.deepEqual(answerBody("attending", { series: { ...SERIES, following: 0 } }, true), { response: "attending", scope: "this" });
  assert.deepEqual(answerBody("attending", { series: null }, true), { response: "attending", scope: "this" });
});

test("the meeting screens show the repeat, the next meeting and the switch", () => {
  const meeting = read("src/app/staff/meeting.tsx");
  assert.match(meeting, /seriesLine\(meeting\.series\)/);
  assert.match(meeting, /title="Next meeting"/);
  assert.match(meeting, /Same answer for \$\{afterIt\(meeting\.series\.following\)\}/);
  assert.match(meeting, /answerBody\(response, meeting, forTheRest\)/);
  // The switch comes before the answer buttons.
  assert.ok(meeting.indexOf("Same answer for") < meeting.indexOf("styles.answers}"));
  assert.match(read("src/app/staff/meetings.tsx"), /m\.repeats/);
  assert.match(read("src/app/staff/workspace.tsx"), /repeats\?: string \| null/);
});
