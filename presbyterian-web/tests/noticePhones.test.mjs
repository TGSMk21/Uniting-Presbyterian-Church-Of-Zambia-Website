// Notices sent to members' phones (docs/tasks/T35-push-notifications.md). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { SECTIONS, formValues, newRowDefaults, phonesLine, valuesFromForm } from "../Utilities/branchContent.mjs";

function form(entries) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

const field = SECTIONS.announcements.fields.find(({ key }) => key === "send_to_phones");

test("a new notice offers to send it to members' phones, ticked", () => {
  assert.equal(field.type, "checkbox");
  assert.equal(field.newOnly, true);
  assert.equal(field.label, "Send to members' phones");
  assert.match(field.help, /07:00/);
  assert.equal(newRowDefaults("announcements").send_to_phones, true);
});

test("the choice is sent only when the notice is new", () => {
  const ticked = form({ title: "Choir", body: "Practice", starts_on: "2026-12-20", send_to_phones: "on" });
  assert.equal(valuesFromForm("announcements", ticked, { isNew: true }).send_to_phones, true);
  const unticked = form({ title: "Choir", body: "Practice", starts_on: "2026-12-20" });
  assert.equal(valuesFromForm("announcements", unticked, { isNew: true }).send_to_phones, false);
  assert.equal("send_to_phones" in valuesFromForm("announcements", ticked, { isNew: false }), false);
  assert.equal(formValues("announcements", { send_to_phones: true }).send_to_phones, true);
});

test("the status line says what happened on members' phones", () => {
  const now = new Date("2026-12-18T19:30:00Z"); // 21:30 in Lusaka
  assert.equal(phonesLine(null, now), "");
  assert.equal(phonesLine({ state: "none" }, now), "");
  assert.equal(phonesLine({ state: "sent", count: 34 }, now), "Sent to 34 phones.");
  assert.equal(phonesLine({ state: "sent", count: 1 }, now), "Sent to 1 phone.");
  assert.equal(phonesLine({ state: "sent", count: 0 }, now), "Sent to members' phones. No phones had notices turned on yet.");
  assert.equal(phonesLine({ state: "dropped" }, now), "Not sent to phones: it was no longer current.");
  assert.equal(
    phonesLine({ state: "waiting", at: "2026-12-19T07:00:00+02:00" }, now),
    "Goes to members' phones at 07:00 on Saturday 19 December.",
  );
  assert.equal(phonesLine({ state: "waiting", at: "2026-12-18T19:00:00Z" }, now), "Going to members' phones now.");
  assert.equal(phonesLine({ state: "waiting", at: "nonsense" }, now), "Going to members' phones now.");
});

test("the edit page shows the status line, and the form shows the help", () => {
  const page = readFileSync(new URL("../app/dashboard/(staff)/content/[branch]/[section]/[id]/page.js", import.meta.url), "utf8");
  assert.match(page, /phonesLine\(data\.phones\)/);
  const formCode = readFileSync(new URL("../components/DashboardComponents/content-form.js", import.meta.url), "utf8");
  assert.match(formCode, /aria-describedby=\{field\.help/);
});

test("the privacy policy explains notifications from the branch", () => {
  const page = readFileSync(new URL("../app/(national)/privacy/page.js", import.meta.url), "utf8");
  assert.match(page, /Firebase Cloud Messaging/);
  assert.match(page, /90 days/);
  assert.match(page, /Delete my information/);
});
