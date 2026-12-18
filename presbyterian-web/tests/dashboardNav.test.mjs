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

test("a branch's staff go straight to their own branch's sections", () => {
  assert.deepEqual(hrefs(editor), [
    "/dashboard",
    "/dashboard/content/chilanga/messages",
    "/dashboard/content/chilanga/announcements",
    "/dashboard/content/chilanga/writings",
    "/dashboard/content",
    "/dashboard/content/chilanga/media",
    "/dashboard/pages",
  ]);
});

test("a minister also manages staff and their branch's requests", () => {
  assert.deepEqual(hrefs(minister).slice(-2), ["/dashboard/staff", "/dashboard/requests"]);
});

test("superusers get every branch's lists and the site-wide sections", () => {
  assert.deepEqual(hrefs(superuser), [
    "/dashboard", "/dashboard/content", "/dashboard/pages",
    "/dashboard/staff", "/dashboard/requests", "/dashboard/giving", "/dashboard/wallets",
    "/dashboard/branches", "/dashboard/hymns", "/dashboard/history",
  ]);
});

test("a finance admin sees only the overview and their own branch's giving", () => {
  assert.deepEqual(hrefs(finance), ["/dashboard", "/dashboard/giving/chilanga"]);
});

test("groups are labelled, and empty ones are left out", () => {
  assert.deepEqual(navGroups(minister).map((g) => g.label), ["", "Content", "People"]);
  assert.deepEqual(navGroups(superuser).map((g) => g.label), ["", "Content", "People", "Giving", "Site"]);
  assert.deepEqual(navGroups(finance).map((g) => g.label), ["", "Giving"]);
});

test("the current page lights up its closest link", () => {
  const links = hrefs(editor);
  assert.equal(activeHref("/dashboard", links), "/dashboard");
  assert.equal(activeHref("/dashboard/content/chilanga/messages/12", links), "/dashboard/content/chilanga/messages");
  assert.equal(activeHref("/dashboard/content/chilanga/sermons", links), "/dashboard/content");
  assert.equal(activeHref("/dashboard/pages/chilanga/home", links), "/dashboard/pages");
  assert.equal(activeHref("/dashboard/contentious", links), "/dashboard");
});

test("Social posts is offered to whoever looks after a branch's posts", () => {
  const last = (staff) => hrefs(staff).filter((href) => href.startsWith("/dashboard/social"));
  assert.deepEqual(last({ ...editor, posts: "chilanga" }), ["/dashboard/social/chilanga"]);
  assert.deepEqual(last({ ...superuser, posts: "all" }), ["/dashboard/social"]);
  assert.deepEqual(last({ is_superuser: false, role: "super_admin", branch: null, posts: "national" }), ["/dashboard/social/national"]);
  // The media team: elders the minister lets go live. Social posts is their only content link.
  const media = { is_superuser: false, role: "elder", branch: { slug: "chilanga", name: "Chilanga" }, posts: "chilanga" };
  assert.deepEqual(navGroups(media).find((g) => g.label === "Content").items.map((i) => i.href), ["/dashboard/social/chilanga"]);
  assert.deepEqual(last({ ...finance, posts: null }), []);
  assert.deepEqual(last({ ...editor, posts: "../../etc" }), [], "only a real scope makes a link");
});
