// Staff, branches and change history in the dashboard (AGENT_EXECUTION_PLAN.md, Task 5.4). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ACTION_WORDS,
  STAFF_ROLES,
  branchFailure,
  branchFromForm,
  canManageStaff,
  changeSummary,
  collapseChanges,
  historyQuery,
  personFailure,
  ministerGroups,
  personFromForm,
  personSummary,
  suggestUsername,
} from "../Utilities/staffAdmin.mjs";

function pyFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "tests" || entry.name === "__pycache__" || entry.name === "migrations") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...pyFiles(full));
    else if (entry.name.endsWith(".py") && !entry.name.startsWith("test_")) out.push(full);
  }
  return out;
}

function form(entries) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

test("who manages staff matches the API", () => {
  assert.equal(canManageStaff({ is_superuser: true, role: "content_editor", branch: null }), true);
  assert.equal(canManageStaff({ is_superuser: false, role: "branch_admin", branch: { slug: "alpha" } }), true);
  assert.equal(canManageStaff({ is_superuser: false, role: "branch_admin", branch: null }), false);
  assert.equal(canManageStaff({ is_superuser: false, role: "content_editor", branch: { slug: "alpha" } }), false);
  assert.equal(canManageStaff({ is_superuser: false, role: "finance_admin", branch: { slug: "alpha" } }), false);
  assert.deepEqual(STAFF_ROLES.map((r) => r.value), ["content_editor", "elder", "branch_admin"]);
});

test("a branch admin's form sends no role or branch; a superuser's does", () => {
  const data = form({ username: " newbie ", first_name: " Grace ", last_name: "Phiri", email: "g@example.org", role: "branch_admin", branch: "beta" });
  assert.deepEqual(personFromForm(data, { superuser: false, isNew: true }), {
    username: "newbie", first_name: "Grace", last_name: "Phiri", email: "g@example.org",
  });
  assert.deepEqual(personFromForm(data, { superuser: true, isNew: true }), {
    username: "newbie", first_name: "Grace", last_name: "Phiri", email: "g@example.org", role: "branch_admin", branch: "beta",
    minister: null,
  });
  // Usernames can't change after.
  assert.equal("username" in personFromForm(data, { superuser: true, isNew: false }), false);
});

test("API complaints go by the right box", () => {
  assert.deepEqual(personFailure(401, null), { signedOut: true });
  assert.equal(personFailure(403, { detail: "You can't change this person's account here." }).error,
    "You can't change this person's account here.");
  assert.equal(personFailure(404, null).error, "This person couldn't be found.");
  const failure = personFailure(400, { username: ["Someone already has this username."], detail: "Odd." });
  assert.equal(failure.fields.username, "Someone already has this username.");
  assert.equal(failure.error, "Odd.");
  assert.match(personFailure(0, null).error, /try again/);
});

test("people are described plainly", () => {
  assert.equal(
    personSummary({ role_label: "Content Editor", branch_name: "Chilanga", is_active: true, must_change_password: true, two_factor_enabled: false }),
    "Content Editor · Chilanga · Hasn't chosen their own password yet",
  );
  assert.equal(
    personSummary({ role_label: "Branch Admin", branch_name: "", is_active: false, must_change_password: false, two_factor_enabled: true }),
    "Branch Admin · Suspended · Two-step login on",
  );
  // Suspended says enough; their password isn't the point then.
  assert.equal(
    personSummary({ role_label: "Content Editor", branch_name: "Chilanga", is_active: false, must_change_password: true, two_factor_enabled: false }),
    "Content Editor · Chilanga · Suspended",
  );
});

test("branch forms", () => {
  const data = form({ name: " Kabwe ", slug: " Kabwe ", contact_email: "k@example.org", youtube_channel_id: " UCx ", is_active: "on" });
  assert.deepEqual(branchFromForm(data, { isNew: true }), {
    name: "Kabwe", slug: "Kabwe", contact_email: "k@example.org", youtube_channel_id: "UCx",
  });
  assert.deepEqual(branchFromForm(data, { isNew: false }), {
    name: "Kabwe", contact_email: "k@example.org", youtube_channel_id: "UCx", is_active: true,
  });
  assert.equal(branchFromForm(form({ name: "K" }), { isNew: false }).is_active, false);
  assert.equal(branchFailure(400, { slug: ["Taken."] }).fields.slug, "Taken.");
});

test("every backend record() action has an ACTION_WORDS entry", () => {
  const backendDir = fileURLToPath(new URL("../../backend/church_erp", import.meta.url));
  const found = new Set();
  for (const file of pyFiles(backendDir)) {
    const src = readFileSync(file, "utf8");
    for (const match of src.matchAll(/\brecord\s*\([^,]+,\s*[^,]+,\s*["']([^"']+)["']/g)) {
      found.add(match[1]);
    }
    for (const match of src.matchAll(/\bself\.note\s*\([^,]+,\s*["']([^"']+)["']/g)) {
      found.add(match[1]);
    }
  }
  assert.ok(found.size >= 10, `expected to find backend actions, got ${[...found]}`);
  for (const action of found) {
    assert.ok(Object.hasOwn(ACTION_WORDS, action), `missing ACTION_WORDS entry for backend action "${action}"`);
  }
});

test("history lines read as plain English sentences", () => {
  assert.equal(
    changeSummary({ name: "Grace Banda", username: "grace", action: "changed", section: "projects", target: "Roof", changes: ["progress", "start_date"] }),
    "Grace Banda changed the project “Roof”: progress, start date",
  );
  assert.equal(
    changeSummary({ username: "boss", action: "suspended", section: "people", target: "newbie", changes: [] }),
    "boss suspended the account “newbie”",
  );
  assert.equal(
    changeSummary({ name: "Grace Banda", username: "grace", action: "changed", section: "pages", branch_name: "Chilanga", target: "home", changes: ["tagline"] }),
    "Grace Banda changed the Chilanga home page: tagline",
  );
  assert.equal(
    changeSummary({ username: "boss", action: "changed", section: "pages", branch_name: "", target: "home", changes: ["hero_title"] }),
    "boss changed the national home page: hero title",
  );
  assert.equal(
    changeSummary({ name: "Grace Banda", username: "grace", action: "bulk_import", section: "hymns", target: "30 hymns (30 new, 0 updated)", changes: [] }),
    "Grace Banda imported 30 hymns (30 new)",
  );
  assert.equal(
    changeSummary({ name: "Grace Banda", username: "grace", action: "bulk_import", section: "hymns", target: "32 hymns (30 new, 2 updated)", changes: [] }),
    "Grace Banda imported 32 hymns (30 new, 2 updated)",
  );
  assert.equal(
    changeSummary({ username: "grace", action: "create", section: "hymns", target: "CH 1", changes: [] }),
    "grace added the hymn “CH 1”",
  );
  assert.equal(
    changeSummary({ username: "grace", action: "some_unknown_code", section: "projects", target: "Hall", changes: [] }),
    "grace changed the project “Hall”",
  );
  assert.equal(
    changeSummary({ username: "grace", action: "password reset", section: "people", target: "newbie", changes: [] }),
    "grace reset the password of the account “newbie”",
  );
  assert.equal(
    changeSummary({ username: "grace", action: "set-password link made", section: "people", target: "newbie", changes: [] }),
    "grace made a set-password link for the account “newbie”",
  );
  assert.equal(
    changeSummary({ username: "boss", action: "two-step login reset", section: "people", target: "admin", changes: [] }),
    "boss reset two-step login for the account “admin”",
  );
  assert.equal(
    changeSummary({ username: "boss", action: "changed", section: "branches", target: "Kabwe", changes: ["is_active", "youtube_channel_id"] }),
    "boss changed the branch “Kabwe”: shown on the website, YouTube channel",
  );
  assert.equal(
    changeSummary({ username: "x", action: "added", section: "something-new", target: "T", changes: [] }),
    "x added “T”",
  );
});

test("consecutive identical history rows collapse and keep the latest time", () => {
  const rows = [
    { id: 5, username: "grace", name: "Grace Banda", action: "changed", section: "pages", branch_name: "Chilanga", target: "home", changes: ["tagline"], at: "2026-12-10T10:05:00Z" },
    { id: 4, username: "grace", name: "Grace Banda", action: "changed", section: "pages", branch_name: "Chilanga", target: "home", changes: ["tagline"], at: "2026-12-10T10:03:00Z" },
    { id: 3, username: "grace", name: "Grace Banda", action: "changed", section: "pages", branch_name: "Chilanga", target: "home", changes: ["tagline"], at: "2026-12-10T10:01:00Z" },
    { id: 2, username: "boss", name: "Boss", action: "added", section: "branches", branch_name: "Kabwe", target: "Kabwe", changes: [], at: "2026-12-10T09:00:00Z" },
    { id: 1, username: "grace", name: "Grace Banda", action: "changed", section: "pages", branch_name: "Chilanga", target: "home", changes: ["tagline"], at: "2026-12-10T08:00:00Z" },
  ];
  const collapsed = collapseChanges(rows);
  assert.equal(collapsed.length, 3);
  assert.equal(collapsed[0].at, "2026-12-10T10:05:00Z");
  assert.equal(collapsed[0].count, 3);
  assert.equal(changeSummary(collapsed[0]), "Grace Banda changed the Chilanga home page: tagline (3 times)");
  assert.equal(collapsed[1].count, 1);
  assert.equal(collapsed[2].count, 1);
});

test("only safe filters reach the API", () => {
  assert.equal(historyQuery({}), "?page=1");
  assert.equal(historyQuery({ page: "2", branch: "chilanga", person: " grace ", section: "projects" }),
    "?page=2&branch=chilanga&person=grace&section=projects");
  assert.equal(historyQuery({ branch: "../x", section: "nope", page: "x" }), "?page=1");
});

// Task 7.1: a minister's account is linked to their minister profile, by superusers only.
test("superusers choose the minister an account belongs to, or none", () => {
  const base = { username: "rev", role: "branch_admin", branch: "alpha" };
  assert.equal(personFromForm(form({ ...base, minister: "7" }), { superuser: true, isNew: true }).minister, 7);
  assert.equal(personFromForm(form({ ...base, minister: "" }), { superuser: true, isNew: false }).minister, null);
  assert.equal("minister" in personFromForm(form({ ...base, minister: "7" }), { superuser: false, isNew: true }), false);
  assert.deepEqual(personFailure(400, { minister: ["This minister already has an account."] }).fields, {
    minister: "This minister already has an account.",
  });
});

test("ministers are offered by branch, saying which already have an account", () => {
  const groups = ministerGroups(
    [
      { id: 1, name: "Banda", branch: "alpha", account_username: "" },
      { id: 2, name: "Mwale", branch: "alpha", account_username: "mwale" },
      { id: 3, name: "Phiri", branch: "beta", account_username: "rev" },
    ],
    [{ slug: "alpha", name: "Alpha" }, { slug: "beta", name: "Beta" }],
    "rev",
  );
  assert.deepEqual(groups, [
    { label: "Alpha", options: [{ value: "1", label: "Banda" }, { value: "2", label: "Mwale (has an account)" }] },
    { label: "Beta", options: [{ value: "3", label: "Phiri" }] },
  ]);
});

test("a linked account says whose it is", () => {
  assert.equal(
    personSummary({ role_label: "Branch Admin", branch_name: "Alpha", is_active: true, minister_name: "Banda" }),
    "Branch Admin · Alpha · Minister: Banda",
  );
});

test("suggestUsername makes lowercase letters-and-dots usernames from names", () => {
  assert.equal(suggestUsername("Grace", "Banda"), "grace.banda");
  assert.equal(suggestUsername("Mary-Anne", "O'Brien"), "maryanne.obrien");
  assert.equal(suggestUsername("  Peter  ", "  Mwale 2 "), "peter.mwale");
  assert.equal(suggestUsername("Grace", ""), "grace");
  assert.equal(suggestUsername("", "Banda"), "banda");
  assert.equal(suggestUsername("", ""), "");
});

test("STAFF_ROLES use sentence case labels and plain one-line descriptions", () => {
  assert.deepEqual(STAFF_ROLES, [
    {
      value: "content_editor",
      label: "Content editor",
      description: "Updates this branch's website: sermons, announcements, events and daily messages.",
    },
    {
      value: "elder",
      label: "Elder or office bearer",
      description: "Uses the shared workspace: meetings, deliverables and documents. No website access.",
    },
    {
      value: "branch_admin",
      label: "Branch admin",
      description: "Everything a content editor does, and adds or removes this branch's people.",
    },
  ]);
});

test("person-form puts names first, uses radio cards for role, and pre-fills username", () => {
  const formSrc = readFileSync(
    fileURLToPath(new URL("../components/DashboardComponents/person-form.js", import.meta.url)),
    "utf8",
  );
  const firstIdx = formSrc.indexOf('label="First name"');
  const lastIdx = formSrc.indexOf('label="Last name"');
  const emailIdx = formSrc.indexOf('label="Email"');
  const branchIdx = formSrc.indexOf('label="Branch"');
  const roleIdx = formSrc.indexOf("type=\"radio\"");
  const userIdx = formSrc.indexOf('label="Username"');
  assert.ok(firstIdx > 0 && firstIdx < lastIdx && lastIdx < emailIdx && emailIdx < branchIdx && branchIdx < roleIdx && roleIdx < userIdx);
  assert.match(formSrc, /What they'll sign in with\. You can change it now, but not later\./);
  assert.match(formSrc, /suggestUsername/);
});

