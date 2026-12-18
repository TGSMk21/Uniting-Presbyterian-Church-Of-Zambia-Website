// Connecting a branch's YouTube channel from the dashboard (T30).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  YOUTUBE_PROBLEMS,
  afterConnecting,
  connectOutcome,
  connectedSince,
  googleAnswer,
  youtubeProblem,
} from "../Utilities/youtubeConnect.mjs";
import { HISTORY_SECTIONS } from "../Utilities/staffAdmin.mjs";

test("back from Google, a connected branch opens its own page with a notice", () => {
  assert.equal(afterConnecting(200, { branch: "alpha", channel_title: "UPCZ Alpha" }),
    "/dashboard/content/alpha/details?youtube=connected#youtube");
});

test("a problem the API ties to a branch is shown on that branch's page, by code only", () => {
  assert.equal(afterConnecting(400, { branch: "alpha", code: "no_channel", detail: "anything" }),
    "/dashboard/content/alpha/details?youtube_problem=no_channel#youtube");
  assert.equal(afterConnecting(409, { branch: "alpha", code: "taken" }),
    "/dashboard/content/alpha/details?youtube_problem=taken#youtube");
  // Unknown codes become a general one.
  assert.equal(afterConnecting(400, { branch: "alpha", code: "<script>" }),
    "/dashboard/content/alpha/details?youtube_problem=refused#youtube");
});

test("without a branch, problems go to the content page, and signed-out people to sign-in", () => {
  assert.equal(afterConnecting(400, { code: "expired" }), "/dashboard/content?youtube_problem=expired");
  assert.equal(afterConnecting(0, null), "/dashboard/content?youtube_problem=unreachable");
  assert.equal(afterConnecting(401, null), "/dashboard/login");
  // A branch that isn't a slug is never put in an address.
  assert.equal(afterConnecting(200, { branch: "../../evil" }), "/dashboard/content?youtube_problem=refused");
});

test("only the parts of Google's answer the API needs are passed on, within limits", () => {
  const params = new URLSearchParams({ state: "s1", code: "4/abc", scope: "x", authuser: "0", error: "" });
  assert.deepEqual(googleAnswer(params), { state: "s1", code: "4/abc", error: "" });
  assert.deepEqual(googleAnswer(new URLSearchParams({ state: "x".repeat(201), error: "access_denied" })),
    { state: "", code: "", error: "access_denied" });
});

test("pressing Connect goes only to Google's own sign-in page", () => {
  assert.deepEqual(connectOutcome(200, { url: "https://accounts.google.com/o/oauth2/v2/auth?x=1" }),
    { url: "https://accounts.google.com/o/oauth2/v2/auth?x=1" });
  assert.deepEqual(connectOutcome(200, { url: "https://evil.example/" }), { error: YOUTUBE_PROBLEMS.refused });
  assert.deepEqual(connectOutcome(503, { code: "not_set_up" }), { error: YOUTUBE_PROBLEMS.not_set_up });
  assert.deepEqual(connectOutcome(403, {}), { error: YOUTUBE_PROBLEMS.not_allowed });
  assert.deepEqual(connectOutcome(401, null), { signedOut: true });
  assert.deepEqual(connectOutcome(0, null), { error: YOUTUBE_PROBLEMS.unreachable });
});

test("problem words are plain, without dashes, and only known codes have words", () => {
  for (const words of Object.values(YOUTUBE_PROBLEMS)) {
    assert.doesNotMatch(words, /[\u2013\u2014]|!/);
    assert.match(words, /\.$/);
  }
  assert.equal(youtubeProblem("constructor"), null);
  assert.equal(youtubeProblem(undefined), null);
});

test("the date it was connected is shown in Zambia's time", () => {
  assert.equal(connectedSince("2026-12-17T23:30:00Z"), "18 December 2026");
  assert.equal(connectedSince(null), "");
  assert.equal(connectedSince("not a date"), "");
});

test("the change history names YouTube changes", () => {
  assert.ok(HISTORY_SECTIONS.some((section) => section.value === "youtube"));
});

test("the return page passes Google's code on without letting it leak", () => {
  const route = readFileSync(new URL("../app/dashboard/youtube/connected/route.js", import.meta.url), "utf8");
  assert.match(route, /Referrer-Policy", "no-referrer"/);
  assert.match(route, /\/staff-youtube\/connected\//);
  assert.doesNotMatch(route, /console\.(log|info)/);
});
