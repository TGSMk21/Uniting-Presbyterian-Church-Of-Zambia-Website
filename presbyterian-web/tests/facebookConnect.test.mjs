// Connecting a branch's Facebook page, and posts Facebook posts by itself (T34).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CHOICE_COOKIE,
  CHOICE_PATH,
  FACEBOOK_PROBLEMS,
  afterConnecting,
  connectOutcome,
  facebookAnswer,
  facebookLine,
  facebookProblem,
  isChoiceKey,
  isDeletionCode,
  isPageId,
  marksFacebookByHand,
  problemOf,
} from "../Utilities/facebookConnect.mjs";
import { HISTORY_SECTIONS, changeSummary } from "../Utilities/staffAdmin.mjs";
import { postSummary, summaryText } from "../Utilities/socialPosts.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const KEY = "k".repeat(43);

test("back from Facebook, a connected page opens the Social posts page with a notice", () => {
  assert.deepEqual(afterConnecting(200, { scope: "alpha", page_name: "UPCZ Alpha" }),
    { path: "/dashboard/social/alpha?facebook=connected#facebook" });
  assert.deepEqual(afterConnecting(200, { scope: "national", page_name: "UPCZ" }),
    { path: "/dashboard/social/national?facebook=connected#facebook" });
});

test("with several pages, the key goes to a cookie, never the address", () => {
  const outcome = afterConnecting(200, { scope: "alpha", choose: KEY });
  assert.deepEqual(outcome, { path: "/dashboard/facebook/choose", choose: KEY });
  assert.doesNotMatch(outcome.path, /k{10}/);
  // A key that doesn't look like one is not passed on.
  assert.deepEqual(afterConnecting(200, { scope: "alpha", choose: "a b" }),
    { path: "/dashboard/social/alpha?facebook=connected#facebook" });
});

test("problems are shown on the scope's page by code only, or on the Social posts page", () => {
  assert.deepEqual(afterConnecting(409, { scope: "alpha", code: "taken", detail: "anything" }),
    { path: "/dashboard/social/alpha?facebook_problem=taken#facebook" });
  assert.deepEqual(afterConnecting(400, { scope: "alpha", code: "<script>" }),
    { path: "/dashboard/social/alpha?facebook_problem=refused#facebook" });
  assert.deepEqual(afterConnecting(400, { code: "expired" }), { path: "/dashboard/social?facebook_problem=expired" });
  assert.deepEqual(afterConnecting(0, null), { path: "/dashboard/social?facebook_problem=unreachable" });
  assert.deepEqual(afterConnecting(401, null), { path: "/dashboard/login" });
  assert.deepEqual(afterConnecting(200, { scope: "../../evil" }), { path: "/dashboard/social?facebook_problem=refused" });
});

test("only the parts of Facebook's answer the API needs are passed on, within limits", () => {
  const params = new URLSearchParams({ state: "s1", code: "AQB", error_reason: "x", granted_scopes: "y" });
  assert.deepEqual(facebookAnswer(params), { state: "s1", code: "AQB", error: "" });
  assert.deepEqual(facebookAnswer(new URLSearchParams({ state: "x".repeat(201), error: "access_denied" })),
    { state: "", code: "", error: "access_denied" });
});

test("pressing Connect goes only to Facebook's own sign-in page", () => {
  const url = "https://www.facebook.com/v26.0/dialog/oauth?client_id=1";
  assert.deepEqual(connectOutcome(200, { url }), { url });
  for (const bad of ["https://www.facebook.com.evil.example/", "https://evil.example/https://www.facebook.com/", "javascript:alert(1)"]) {
    assert.deepEqual(connectOutcome(200, { url: bad }), { error: FACEBOOK_PROBLEMS.refused }, bad);
  }
  assert.deepEqual(connectOutcome(503, { code: "not_set_up" }), { error: FACEBOOK_PROBLEMS.not_set_up });
  assert.deepEqual(connectOutcome(403, {}), { error: FACEBOOK_PROBLEMS.not_allowed });
  assert.deepEqual(connectOutcome(401, null), { signedOut: true });
  assert.deepEqual(connectOutcome(0, null), { error: FACEBOOK_PROBLEMS.unreachable });
});

test("choosing and disconnecting problems use the dashboard's words", () => {
  assert.equal(problemOf(503, { code: "still_there", detail: "x" }), FACEBOOK_PROBLEMS.still_there);
  assert.equal(problemOf(400, { detail: "Please choose one of the pages listed." }), "Please choose one of the pages listed.");
  assert.equal(problemOf(400, { detail: "<b>raw" }), FACEBOOK_PROBLEMS.refused);
  assert.equal(problemOf(0, null), FACEBOOK_PROBLEMS.unreachable);
  assert.equal(problemOf(403, { code: "not_yours" }), FACEBOOK_PROBLEMS.not_yours);
});

test("keys, page IDs and deletion codes are checked before use", () => {
  assert.ok(isChoiceKey(KEY));
  assert.ok(!isChoiceKey("short") && !isChoiceKey(undefined) && !isChoiceKey("a".repeat(201)));
  assert.ok(isPageId("1234567890") && !isPageId("12a") && !isPageId(""));
  assert.ok(isDeletionCode("0123456789abcdef0123") && !isDeletionCode("../x") && !isDeletionCode("ABCDEF0123456789abcd"));
});

test("problem words are plain, without dashes, and only known codes have words", () => {
  for (const words of Object.values(FACEBOOK_PROBLEMS)) {
    assert.doesNotMatch(words, /[\u2013\u2014]|!/);
    assert.match(words, /\.$/);
    assert.doesNotMatch(words, /congregation/i);
  }
  assert.equal(facebookProblem("constructor"), null);
  assert.equal(facebookProblem("__proto__"), null);
});

test("a post says how it stands with Facebook", () => {
  const planned = "2026-12-20T07:00:00Z";
  assert.deepEqual(facebookLine({ facebook_state: "scheduled", planned_for: planned }),
    { tone: "success", text: "Facebook posts it by itself on Sunday 20 December, 09:00. Nothing to do on Facebook.", url: "" });
  assert.deepEqual(facebookLine({ facebook_state: "published", facebook_url: "https://www.facebook.com/1_2" }),
    { tone: "success", text: "Facebook posted it by itself.", url: "https://www.facebook.com/1_2" });
  assert.equal(facebookLine({ facebook_state: "published", facebook_url: "javascript:alert(1)" }).url, "");
  assert.deepEqual(facebookLine({ facebook_state: "failed", facebook_problem: "Facebook didn't take this post. Please share it from the phone instead." }),
    { tone: "warning", text: "Facebook didn't take this post. Please share it from the phone instead.", url: "" });
  assert.match(facebookLine({ facebook_by_itself: true, status: "approved", facebook_text: "Come", planned_for: null }).text,
    /Give it a day and time/);
  assert.equal(facebookLine({ facebook_by_itself: false, status: "approved", facebook_text: "Come" }), null);
});

test("Facebook isn't marked by hand while Facebook has the post", () => {
  assert.equal(marksFacebookByHand({ facebook_state: "scheduled" }), false);
  assert.equal(marksFacebookByHand({ facebook_state: "published" }), false);
  assert.equal(marksFacebookByHand({ facebook_state: "failed" }), true);
  assert.equal(marksFacebookByHand({ facebook_state: "" }), true);
  assert.match(read("components/DashboardComponents/post-parts.js"), /marksFacebookByHand\(post\)/);
});

test("the change history names Facebook page connections", () => {
  assert.ok(HISTORY_SECTIONS.some(({ value }) => value === "facebook"));
  assert.equal(changeSummary({ username: "mary", action: "connected", section: "facebook", target: "UPCZ Alpha", changes: [] }),
    "mary connected the Facebook page “UPCZ Alpha”");
});

test("the return page passes the answer on as the person signed in and keeps the code out of logs", () => {
  const route = read("app/dashboard/facebook/connected/route.js");
  assert.match(route, /\/staff-facebook\/connected\//);
  assert.match(route, /Referrer-Policy", "no-referrer"/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /path: CHOICE_PATH/);
  assert.equal(CHOICE_PATH, "/dashboard/facebook");
  assert.ok(CHOICE_COOKIE);
  // The choose step reads the key from the cookie, never from the form.
  const actions = read("app/dashboard/facebook-actions.js");
  assert.match(actions, /store\.get\(CHOICE_COOKIE\)/);
  assert.doesNotMatch(actions, /formData\.get\("key"\)/);
});

test("the Social posts page shows the Facebook card, and the privacy policy explains it", () => {
  assert.match(read("app/dashboard/(staff)/social/[scope]/page.js"), /<FacebookCard/);
  const privacy = read("app/(national)/privacy/page.js");
  assert.match(privacy, /Connecting a branch&rsquo;s Facebook page/);
  assert.match(privacy, /href="\/facebook-data-deletion"/);
  const deletion = read("app/(national)/facebook-data-deletion/page.js");
  assert.match(deletion, /isDeletionCode\(code\)/);
  assert.doesNotMatch(deletion.replace(/title:.*\n/g, ""), /[\u2013\u2014]/);
});

test("the list says which posts Facebook posts by itself and which need the phone", () => {
  assert.equal(summaryText({ waiting: 1, facebook_problems: 2 }), "1 waiting for approval · 2 to share on Facebook from the phone");
  const planned = { source: "From a notice", stage: "planned", planned_for: "2026-12-20T07:00:00Z" };
  assert.equal(postSummary({ ...planned, facebook_state: "scheduled" }),
    "From a notice · Sunday 20 December, 09:00 · Facebook posts it by itself");
  assert.equal(postSummary({ ...planned, facebook_state: "failed", facebook_problem: "Facebook didn't take this post." }),
    "From a notice · Sunday 20 December, 09:00 · Share on Facebook from the phone");
  assert.equal(postSummary({ ...planned, facebook_state: "" }), "From a notice · Sunday 20 December, 09:00");
});

test("the branch question doesn't cover the policy pages", () => {
  const picker = read("components/UniversalComponents/my-branch.js");
  assert.match(picker, /NO_PICKER = new Set\(\["\/find-a-branch", "\/privacy", "\/facebook-data-deletion"\]\)/);
});
