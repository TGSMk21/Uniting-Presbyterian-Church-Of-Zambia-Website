import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { branchHubSections, branchThingsToCheck } from "../Utilities/branchHub.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("branchHubSections groups every branch area in plain English without jargon", () => {
  const sections = branchHubSections("chilanga", {
    slug: "chilanga",
    name: "Chilanga",
    drafts: 3,
    ai_drafts: 2,
    sermons_waiting: 1,
    tomorrow_published: false,
  });

  assert.deepEqual(sections.map((s) => s.title), [
    "On your website",
    "Daily messages",
    "Private to your branch",
  ]);
  assert.deepEqual(sections[0].rows.map((r) => r.label), [
    "Announcements",
    "Sermons",
    "Events",
    "Projects",
    "Ministers",
    "Service times",
    "Contact details and map",
    "Page wording",
  ]);
  assert.deepEqual(sections[1].rows.map((r) => r.label), ["Daily messages", "Written sermons"]);
  assert.deepEqual(sections[2].rows.map((r) => r.label), ["Media library"]);

  const allRows = sections.flatMap((s) => s.rows);
  for (const row of allRows) {
    assert.doesNotMatch(row.summary, /AI draft settings|Find a branch pin|[–—]/);
  }

  const details = allRows.find((r) => r.key === "details");
  assert.equal(details.summary, "Phone, email, address and where the branch is on the map");
  const pages = allRows.find((r) => r.key === "pages");
  assert.equal(pages.href, "/dashboard/content/chilanga/pages");

  // Chips come only from /staff-overview/ counts.
  const messages = allRows.find((r) => r.key === "messages");
  assert.deepEqual(messages.chips, [
    { text: "3 to check", tone: "warning" },
    { text: "No message for tomorrow", tone: "warning" },
  ]);
  const writings = allRows.find((r) => r.key === "writings");
  assert.deepEqual(writings.chips, [{ text: "1 being read", tone: "neutral" }]);
  const sermons = allRows.find((r) => r.key === "sermons");
  assert.deepEqual(sermons.chips, []);
});

test("branchHubSections omits warning chips when nothing needs attention", () => {
  const sections = branchHubSections("chilanga", {
    slug: "chilanga",
    name: "Chilanga",
    drafts: 0,
    ai_drafts: 0,
    sermons_waiting: 0,
    tomorrow_published: true,
  });
  const messages = sections[1].rows.find((r) => r.key === "messages");
  const writings = sections[1].rows.find((r) => r.key === "writings");
  assert.deepEqual(messages.chips, []);
  assert.deepEqual(writings.chips, []);
});

test("branchThingsToCheck summarises superuser table status cleanly", () => {
  assert.equal(branchThingsToCheck({ drafts: 0, sermons_waiting: 0 }), "Nothing waiting");
  assert.equal(branchThingsToCheck({ drafts: 1, sermons_waiting: 0 }), "1 draft to check");
  assert.equal(branchThingsToCheck({ drafts: 3, sermons_waiting: 2 }), "3 drafts to check, 2 sermons being read");
  assert.equal(branchThingsToCheck({ drafts: 0, sermons_waiting: 1 }), "1 sermon being read");
});

test("hub, content, and pages routes reuse T15 shared parts and redirect one-branch staff", () => {
  const hub = read("app/dashboard/(staff)/content/[branch]/page.js");
  assert.match(hub, /PageHeader/);
  assert.match(hub, /StatusChip/);
  assert.match(hub, /AutoSubmit/);

  const content = read("app/dashboard/(staff)/content/page.js");
  assert.match(content, /redirect\(/);
  assert.match(content, /PageHeader/);
  assert.match(content, /StatusChip/);
  assert.doesNotMatch(content, /dash-page-head/);
  assert.doesNotMatch(content, /dash-card-grid/);

  const pages = read("app/dashboard/(staff)/pages/page.js");
  assert.match(pages, /redirect\(/);
  assert.match(pages, /National site/);
});
