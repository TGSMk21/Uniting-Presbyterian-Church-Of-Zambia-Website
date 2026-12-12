// The dashboard's sidebar (AGENT_EXECUTION_PLAN.md, Task 7.3). Run: npm test
// It only offers what each person can use; the API still checks everything.
import { test } from "node:test";
import assert from "node:assert/strict";

import { activeHref, navGroups } from "../Utilities/dashboardNav.mjs";

const minister = { is_superuser: false, role: "branch_admin", branch: { slug: "chilanga", name: "Chilanga" } };
const editor = { ...minister, role: "content_editor" };
const superuser = { is_superuser: true, role: "content_editor", branch: null };
const finance = { is_superuser: false, role: "finance_admin", branch: { slug: "chilanga", name: "Chilanga" } };

const hrefs = (staff) => navGroups(staff).flatMap((group) => group.items.map((item) => item.href));
const items = (staff) => navGroups(staff).flatMap((group) => group.items);

test("branch staff get Your branch hub and Daily messages shortcut only in Content", () => {
  assert.deepEqual(items(editor), [
    { href: "/dashboard", label: "Overview", icon: "overview" },
    { href: "/dashboard/content/chilanga", label: "Your branch", icon: "content" },
    { href: "/dashboard/content/chilanga/messages", label: "Daily messages", icon: "messages" },
  ]);
});

test("a minister also manages staff and their branch's requests", () => {
  assert.deepEqual(hrefs(minister).slice(-2), ["/dashboard/staff", "/dashboard/requests"]);
});

test("superusers get Branch websites, National site, People and Site sections", () => {
  assert.deepEqual(hrefs(superuser), [
    "/dashboard", "/dashboard/content", "/dashboard/pages",
    "/dashboard/staff", "/dashboard/requests", "/dashboard/branches", "/dashboard/hymns", "/dashboard/history",
  ]);
  const content = navGroups(superuser).find((g) => g.label === "Content").items;
  assert.deepEqual(content.map((i) => i.label), ["Branch websites", "National site"]);
});

test("roles without content see only the overview", () => {
  assert.deepEqual(hrefs(finance), ["/dashboard"]);
});

test("groups are labelled, and empty ones are left out", () => {
  assert.deepEqual(navGroups(minister).map((g) => g.label), ["", "Content", "People"]);
  assert.deepEqual(navGroups(superuser).map((g) => g.label), ["", "Content", "People", "Site"]);
  assert.deepEqual(navGroups(finance).map((g) => g.label), [""]);
});

test("the current page lights up Your branch or Branch websites under /dashboard/content/...", () => {
  const editorLinks = hrefs(editor);
  assert.equal(activeHref("/dashboard", editorLinks), "/dashboard");
  assert.equal(activeHref("/dashboard/content/chilanga", editorLinks), "/dashboard/content/chilanga");
  assert.equal(activeHref("/dashboard/content/chilanga/messages/12", editorLinks), "/dashboard/content/chilanga/messages");
  assert.equal(activeHref("/dashboard/content/chilanga/sermons", editorLinks), "/dashboard/content/chilanga");
  assert.equal(activeHref("/dashboard/content/chilanga/pages", editorLinks), "/dashboard/content/chilanga");
  assert.equal(activeHref("/dashboard/pages/chilanga/home", editorLinks), "/dashboard/content/chilanga");
  assert.equal(activeHref("/dashboard/contentious", editorLinks), "/dashboard");

  const superLinks = hrefs(superuser);
  assert.equal(activeHref("/dashboard/content", superLinks), "/dashboard/content");
  assert.equal(activeHref("/dashboard/content/chilanga", superLinks), "/dashboard/content");
  assert.equal(activeHref("/dashboard/content/chilanga/sermons", superLinks), "/dashboard/content");
  assert.equal(activeHref("/dashboard/pages", superLinks), "/dashboard/pages");
  assert.equal(activeHref("/dashboard/pages/national/home", superLinks), "/dashboard/pages");
  assert.equal(activeHref("/dashboard/pages/chilanga/home", superLinks), "/dashboard/content");
});
