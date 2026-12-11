// The Overview's work list (AGENT_EXECUTION_PLAN.md, Task 7.3). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

import { attentionItems, greeting, groupAttention } from "../Utilities/overview.mjs";
import { workspaceAttention } from "../Utilities/deliverables.mjs";

const branch = (extra = {}) => ({
  slug: "chilanga", name: "Chilanga", ai_drafts: 0, drafts: 0, sermons_waiting: 0, tomorrow_published: true, ...extra,
});
const overview = (branches, extra = {}) => ({ tomorrow: "2026-11-09", branches, requests_waiting: null, ...extra });

test("nothing to do gives an empty list", () => {
  assert.deepEqual(attentionItems(overview([branch()])), []);
  assert.deepEqual(groupAttention([]), []);
});

test("each kind of task links to where it's done and carries a status chip", () => {
  const items = attentionItems(overview(
    [branch({ ai_drafts: 2, tomorrow_published: false, sermons_waiting: 3 })],
    { requests_waiting: 1 },
  ));
  assert.deepEqual(items.map(({ text, href, chip, group }) => [text, href, chip, group]), [
    ["1 access request waiting", "/dashboard/requests", { text: "Waiting", tone: "warning" }, "waiting"],
    ["2 AI drafts to check", "/dashboard/content/chilanga/messages?status=pending_review", { text: "To check", tone: "warning" }, "waiting"],
    ["No daily message published for tomorrow, Mon 9 Nov", "/dashboard/content/chilanga/messages", { text: "Tomorrow", tone: "neutral" }, "website"],
    ["3 sermons being read for daily messages", "/dashboard/content/chilanga/writings", { text: "In progress", tone: "neutral" }, "website"],
  ]);
  for (const item of items) {
    assert.ok(item.chip?.text, "every attention item needs chip text");
    assert.ok(!("tone" in item && !item.chip), "no item may have tone without chip");
  }
});

test("attention items are grouped in priority order and empty groups are hidden", () => {
  const items = [
    ...workspaceAttention({
      answer_needed: 1,
      to_review: 1,
      unread_documents: 2,
      deliverables: [
        { id: 1, title: "Minutes", overdue: true, due_on: "2026-11-10", meeting: { id: 3, title: "Session" } },
        { id: 2, title: "Budget", overdue: false, due_on: "2026-12-14", meeting: { id: 4, title: "Finance" } },
      ],
      meetings: [{ id: 4, title: "Finance", starts_at: "2026-11-14T08:00:00Z", ends_at: null }],
    }),
    ...attentionItems(overview(
      [branch({ ai_drafts: 1, tomorrow_published: false, sermons_waiting: 1 })],
      { requests_waiting: 1 },
    )),
  ];
  for (const item of items) {
    assert.ok(item.chip?.text, `missing chip text on ${item.text}`);
    assert.ok(item.chip?.tone, `missing chip tone on ${item.text}`);
    assert.equal("tone" in item, false, `unexpected bare tone on ${item.text}`);
  }
  const groups = groupAttention(items);
  assert.deepEqual(groups.map((g) => g.label), ["Overdue", "Waiting on you", "Coming up", "Website"]);
  assert.deepEqual(groups[0].items.map((i) => i.chip.text), ["Overdue"]);
  assert.deepEqual(groups[1].items.map((i) => i.chip.text), ["To check", "Reply needed", "Waiting", "To check"]);
  assert.deepEqual(groups[2].items.map((i) => i.chip.text), ["Due Mon 14 Dec", "Next meeting", "New"]);
  assert.deepEqual(groups[3].items.map((i) => i.chip.text), ["Tomorrow", "In progress"]);

  // Empty groups are omitted.
  const websiteOnly = groupAttention(attentionItems(overview([branch({ tomorrow_published: false })])));
  assert.deepEqual(websiteOnly.map((g) => g.label), ["Website"]);
});

test("with several branches, each task says which branch", () => {
  const items = attentionItems(overview([
    branch({ ai_drafts: 1 }),
    branch({ slug: "kabwe", name: "Kabwe", ai_drafts: 1 }),
  ]));
  assert.deepEqual(items.map((item) => item.text), ["Chilanga: 1 AI draft to check", "Kabwe: 1 AI draft to check"]);
});

test("greetings follow the time of day in Zambia", () => {
  assert.equal(greeting("Grace Banda", new Date("2026-11-08T05:00:00Z")), "Good morning, Grace");
  assert.equal(greeting("Grace Banda", new Date("2026-11-08T12:00:00Z")), "Good afternoon, Grace");
  assert.equal(greeting("grace.banda", new Date("2026-11-08T17:00:00Z")), "Good evening, grace.banda");
});
