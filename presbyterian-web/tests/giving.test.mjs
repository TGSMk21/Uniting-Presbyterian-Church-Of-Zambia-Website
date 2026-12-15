// The dashboard's Giving section (docs/design/GIVING.md). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  apiError, canSeeGiving, giftFilters, givingApiPath, givingExportHref, givingHome, givingNav, handEnteredBody,
  kwacha, monthLabel, networkLabel, statusTone,
} from "../Utilities/giving.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const finance = { is_superuser: false, role: "finance_admin", branch: { slug: "chilanga", name: "Chilanga" } };
const superuser = { is_superuser: true, role: "content_editor", branch: null };
const minister = { is_superuser: false, role: "branch_admin", branch: { slug: "chilanga", name: "Chilanga" } };

test("only a branch's finance admin and superusers see giving", () => {
  assert.equal(canSeeGiving(finance), true);
  assert.equal(canSeeGiving(superuser), true);
  for (const role of ["branch_admin", "content_editor", "super_admin", "minister"]) {
    assert.equal(canSeeGiving({ ...minister, role }), false, role);
  }
  assert.equal(canSeeGiving({ ...finance, branch: null }), false, "a finance admin with no branch");
  assert.equal(canSeeGiving(null), false);
});

test("a finance admin goes straight to their own branch; superusers also get the wallets", () => {
  assert.equal(givingHome(finance), "/dashboard/giving/chilanga");
  assert.equal(givingHome(superuser), "/dashboard/giving");
  assert.equal(givingHome(minister), null);
  assert.deepEqual(givingNav(finance).map((item) => item.href), ["/dashboard/giving/chilanga"]);
  assert.deepEqual(givingNav(superuser).map((item) => item.href), ["/dashboard/giving", "/dashboard/wallets"]);
  assert.deepEqual(givingNav(minister), []);
});

test("amounts are shown in kwacha", () => {
  assert.equal(kwacha("1234.5"), "K1,234.50");
  assert.equal(kwacha("0"), "K0.00");
  assert.equal(kwacha("-20"), "-K20.00");
  assert.equal(kwacha("not a number"), "K0.00");
  assert.equal(monthLabel("2026-03"), "Mar 2026");
  assert.equal(monthLabel("March"), "");
  assert.equal(statusTone("received"), "success");
  assert.equal(statusTone("held"), "warning");
  assert.equal(statusTone("void"), "neutral");
});

test("only valid filters reach the API", () => {
  assert.equal(giftFilters({ type: "tithe", source: "app", status: "held", from: "2026-01-01", to: "2026-12-31", q: " Mary ", page: "2" }),
    "?from=2026-01-01&to=2026-12-31&type=tithe&source=app&status=held&q=Mary&page=2");
  assert.equal(giftFilters({ type: "rent", source: "x", status: "lost", from: "monday", to: "../x", page: "-1" }), "");
  assert.equal(giftFilters({ page: "3" }, { withPage: false }), "");
  assert.equal(giftFilters({ q: "x".repeat(300) }).length, "?q=".length + 100);
});

test("addresses are built only for real branch names", () => {
  assert.equal(givingApiPath("chilanga", "gifts", { status: "held" }), "/staff/chilanga/giving/?status=held");
  assert.equal(givingApiPath("chilanga", "export", { status: "held", page: "4" }), "/staff/chilanga/giving/export/?status=held");
  assert.equal(givingApiPath("chilanga", "summary", { year: "2025" }), "/staff/chilanga/giving/summary/?year=2025");
  assert.equal(givingApiPath("chilanga", "summary", { year: "1066" }), "/staff/chilanga/giving/summary/");
  assert.equal(givingApiPath("chilanga", "payouts"), "/staff/chilanga/payouts/");
  assert.equal(givingApiPath("../staff-people", "gifts"), null);
  assert.equal(givingApiPath("chilanga", "wallets"), null);
  assert.equal(givingExportHref("chilanga", { source: "staff", page: "2" }), "/dashboard/giving/chilanga/export?source=staff");
});

test("a hand-entered record is sent with only what was filled in", () => {
  const form = new Map(Object.entries({
    giving_type: "project", project: "7", amount: " 250.00 ", payment_method: "cash", member_name: "", notes: "", date: "2026-12-06", reference_number: "",
  }));
  assert.deepEqual(handEnteredBody(form), {
    giving_type: "project", amount: "250.00", payment_method: "cash", member_name: "", notes: "", date: "2026-12-06", project: 7,
  });
  form.set("giving_type", "tithe");
  assert.equal("project" in handEnteredBody(form), false);
});

test("the API's answers become one plain sentence", () => {
  assert.equal(apiError({ code: ["That code isn't right."] }, 400), "That code isn't right.");
  assert.equal(apiError({ detail: "You can't see this branch's giving." }, 403), "You can't see this branch's giving.");
  // No status codes: the person is told what to do, with the crash reference when there is one.
  assert.equal(apiError(null, 503), "This couldn't be saved. Please try again in a moment. If it keeps happening, tell the church office.");
  assert.match(apiError({ detail: "Something went wrong on our side.", reference: "E-7F3K2Q" }, 500), /tell the church office this reference: E-7F3K2Q\.$/);
});

test("every giving action checks who is signed in, and superuser-only ones say so", () => {
  const actions = read("app/dashboard/(staff)/giving/giving-actions.js");
  const exported = [...actions.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]);
  assert.ok(exported.length >= 8);
  for (const name of exported) {
    const body = actions.split(`export async function ${name}(`)[1].split("export async function")[0];
    assert.match(body, /await signedIn\(/, `${name} checks who is signed in`);
  }
  for (const name of ["releaseGift", "settlePayout", "setPayouts", "saveWallet"]) {
    const body = actions.split(`export async function ${name}(`)[1].split("export async function")[0];
    assert.match(body, /signedIn\(\{ superuser: true \}\)/, `${name} is for superusers`);
  }
});

test("the pages refuse people who can't see giving", () => {
  const branchPage = read("app/dashboard/(staff)/giving/[branch]/page.js");
  assert.match(branchPage, /if \(!isBranchSlug\(branch\) \|\| !canSeeGiving\(staff\)\) notFound\(\)/);
  assert.match(branchPage, /if \(!staff\.is_superuser && staff\.branch\?\.slug !== branch\) notFound\(\)/);
  assert.match(read("app/dashboard/(staff)/giving/page.js"), /if \(!canSeeGiving\(staff\)\) notFound\(\)/);
  assert.match(read("app/dashboard/(staff)/wallets/page.js"), /if \(!staff\.is_superuser\) notFound\(\)/);
});

test("the giving pages are written without em dashes", () => {
  for (const path of [
    "app/dashboard/(staff)/giving/page.js", "app/dashboard/(staff)/giving/[branch]/page.js",
    "app/dashboard/(staff)/giving/giving-client.js", "app/dashboard/(staff)/giving/giving-actions.js",
    "app/dashboard/(staff)/wallets/page.js", "Utilities/giving.mjs",
  ]) {
    assert.doesNotMatch(read(path), /[—–]/, path);
  }
});

test("network names read as the brand, whatever form Lipila or the wallet uses", () => {
  assert.equal(networkLabel("AirtelMoney"), "Airtel Money");
  assert.equal(networkLabel("airtel"), "Airtel Money");
  assert.equal(networkLabel("MtnMoney"), "MTN MoMo");
  assert.equal(networkLabel("ZamtelKwacha"), "Zamtel Kwacha");
  assert.equal(networkLabel("SomethingNew"), "SomethingNew");
  assert.equal(networkLabel(null), "");
});
