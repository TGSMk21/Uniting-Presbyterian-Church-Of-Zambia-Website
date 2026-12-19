// Messages from the church's server (T35): what the phone tells the server and when, where a
// tapped message goes, and the words around the switches.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PUSH_KEY, PUSH_SENT_KEY, RESEND_AFTER_MS, SWITCHES, answeredChoice, cleanChoice, emptyChoice, needsSending, pushNote, registration,
  routeForPush, shouldAsk,
} from "../src/lib/push.js";
import { phonesLine } from "../src/lib/staffContent.js";
import { keysToRemove } from "../src/lib/wipe.js";

const TOKEN = "fcm-token:" + "x".repeat(140);

test("a saved choice is made safe, and starts with everything off and nothing asked", () => {
  assert.deepEqual(SWITCHES, ["live", "daily", "events", "notices"]);
  assert.deepEqual(emptyChoice(), { live: false, daily: false, events: false, notices: false, asked: false });
  assert.deepEqual(cleanChoice(null), emptyChoice());
  assert.deepEqual(cleanChoice({ live: "yes", daily: true, notices: true, asked: "true" }),
    { live: false, daily: true, events: false, notices: true, asked: false });
  // The first test build saved a card answer instead: the question is asked again.
  assert.equal(cleanChoice({ live: true, notices: true, card: "on" }).asked, false);
});

test("the question at the start: asked once, everything on if allowed, off if not", () => {
  assert.deepEqual(answeredChoice(true), { live: true, daily: true, events: true, notices: true, asked: true });
  assert.deepEqual(answeredChoice(false), { live: false, daily: false, events: false, notices: false, asked: true });
  const base = { choice: emptyChoice(), available: true, branch: "alpha" };
  assert.equal(shouldAsk(base), true);
  assert.equal(shouldAsk({ ...base, choice: answeredChoice(false) }), false, "asked already");
  assert.equal(shouldAsk({ ...base, available: false }), false, "a build that can't receive messages");
  assert.equal(shouldAsk({ ...base, branch: "" }), false, "not before a branch is chosen");
});

test("the server is told the branch and the switches, and nothing is on without a branch", () => {
  const choice = answeredChoice(true);
  assert.deepEqual(registration({ token: TOKEN, branch: "alpha", choice, staff: false }),
    { token: TOKEN, branch: "alpha", live: true, daily: true, events: true, notices: true, staff: false });
  assert.deepEqual(registration({ token: TOKEN, branch: "", choice, staff: true }),
    { token: TOKEN, branch: "", live: false, daily: false, events: false, notices: false, staff: true });
  assert.equal(registration({ token: TOKEN, branch: "Not a slug", choice }).branch, "");
});

test("the server is told when something changes, and otherwise once a day", () => {
  const now = 1_800_000_000_000;
  const next = registration({ token: TOKEN, branch: "alpha", choice: { live: true, notices: false }, staff: false });
  const last = { ...next, at: now - 1000 };
  assert.equal(needsSending(null, next, now), true, "never told");
  assert.equal(needsSending(last, next, now), false, "told a moment ago");
  assert.equal(needsSending({ ...last, at: now - RESEND_AFTER_MS }, next, now), true, "a day later");
  assert.equal(needsSending(last, { ...next, branch: "beta" }, now), true, "a new branch");
  assert.equal(needsSending(last, { ...next, notices: true }, now), true, "a switch");
  assert.equal(needsSending(last, { ...next, daily: true }, now), true, "the daily switch");
  assert.equal(needsSending(last, { ...next, events: true }, now), true, "the events switch");
  assert.equal(needsSending(last, { ...next, token: TOKEN + "y" }, now), true, "a new address");
  assert.equal(needsSending(last, { ...next, staff: true }, now), true, "signed in as staff");
  // Everything off: the server is told once, so it forgets the phone, and then left alone.
  const off = { ...next, live: false };
  assert.equal(needsSending(last, off, now), true);
  assert.equal(needsSending({ ...off, at: now - 2 * RESEND_AFTER_MS }, off, now), false);
  assert.equal(needsSending(null, off, now), false, "never registered, nothing on: no call");
  assert.equal(needsSending(null, { ...next, token: null }, now), false, "no address: no call");
});

test("a tapped message opens Today, the message, the event, the notice, the post or the dashboard", () => {
  const site = "https://upcz.example";
  assert.deepEqual(routeForPush({ open: "live", branch: "alpha" }), { pathname: "/" });
  assert.deepEqual(routeForPush({ open: "message", branch: "alpha", id: "31" }), { pathname: "/message/[id]", params: { id: "31" } });
  assert.deepEqual(routeForPush({ open: "event", branch: "alpha", id: "8" }), { pathname: "/event/[id]", params: { id: "8" } });
  assert.deepEqual(routeForPush({ open: "messages", scope: "alpha" }), { pathname: "/staff/messages", params: { branch: "alpha" } });
  assert.deepEqual(routeForPush({ open: "dashboard", link: "/dashboard/workspace/meetings/4" }, { site }),
    { external: "https://upcz.example/dashboard/workspace/meetings/4" });
  assert.equal(routeForPush({ open: "dashboard", link: "/dashboard/x" }), null, "no site, nowhere to go");
  // The workspace opens in the app (T40), with or without the website's address.
  assert.deepEqual(routeForPush({ open: "dashboard", link: "/dashboard/meetings/12" }),
    { pathname: "/staff/meeting", params: { id: "12" } });
  assert.deepEqual(routeForPush({ open: "dashboard", link: "/dashboard/documents/7" }, { site }),
    { pathname: "/staff/document", params: { id: "7" } });
  assert.deepEqual(routeForPush({ open: "dashboard", link: "/dashboard/deliverables" }, { site }),
    { pathname: "/staff/work", params: {} });
  assert.deepEqual(routeForPush({ open: "dashboard", link: "/dashboard/giving" }, { site }),
    { external: "https://upcz.example/dashboard/giving" }, "giving stays on the website");
  for (const link of ["https://evil.example/dashboard", "//evil.example/dashboard", "/dashboard/../../x y", "/elsewhere", "/dashboard//evil.example"]) {
    assert.equal(routeForPush({ open: "dashboard", link }, { site }), null, link);
  }
  assert.deepEqual(routeForPush({ open: "notice", branch: "alpha", id: "12" }), { pathname: "/notices", params: { open: "12" } });
  assert.deepEqual(routeForPush({ open: "posts", scope: "national" }), { pathname: "/staff/posts", params: { scope: "national" } });
  // A post is opened by the post reminders' handler while the app runs; here only on a cold start.
  assert.equal(routeForPush({ postId: "7", scope: "alpha" }), null);
  assert.deepEqual(routeForPush({ postId: "7", scope: "alpha" }, { cold: true }), { pathname: "/staff/post", params: { scope: "alpha", id: "7" } });
  for (const bad of [null, "live", {}, { open: "notice", id: "../x" }, { open: "live", branch: "A B" }, { open: "posts", scope: "x/../y" },
    { postId: "7; drop", scope: "alpha" }, { open: "elsewhere" }, { open: "message", id: "x" }, { open: "event", id: "1 2" },
    { open: "messages", scope: "A/B" }]) {
    assert.equal(routeForPush(bad, { cold: true }), null, JSON.stringify(bad));
  }
});

test("the words under the switches say what is wrong, if anything", () => {
  assert.match(pushNote({ available: false }), /can't receive messages from your branch yet\./);
  assert.match(pushNote({ available: true, permission: "denied" }), /phone's settings/);
  assert.match(pushNote({ available: true, permission: "granted", failed: true }), /couldn't reach the church's server/);
  assert.equal(pushNote({ available: true, permission: "granted" }),
    "Only this phone's notification address, your branch and these choices are sent to the church's server.");
});

test("deleting my information removes the choice and what the server was told", () => {
  assert.deepEqual(keysToRemove([PUSH_KEY, PUSH_SENT_KEY, "upcz.theme"]), [PUSH_KEY, PUSH_SENT_KEY]);
});

test("a notice's message to phones is described in a sentence, in Zambia's time", () => {
  const now = new Date("2026-12-18T08:00:00Z");
  assert.equal(phonesLine(null, now), "");
  assert.equal(phonesLine({ state: "sent", count: 34 }, now), "Sent to 34 phones.");
  assert.equal(phonesLine({ state: "sent", count: 1 }, now), "Sent to 1 phone.");
  assert.equal(phonesLine({ state: "sent", count: 0 }, now), "Sent to members' phones. No phones had notices turned on yet.");
  assert.equal(phonesLine({ state: "waiting", at: "2026-12-21T05:00:00Z" }, now), "Goes to members' phones at 07:00 on Mon 21 Dec.");
  assert.equal(phonesLine({ state: "waiting", at: "2026-12-18T07:00:00Z" }, now), "Going to members' phones now.");
  assert.equal(phonesLine({ state: "dropped" }, now), "Not sent to phones: it was no longer current.");
});
