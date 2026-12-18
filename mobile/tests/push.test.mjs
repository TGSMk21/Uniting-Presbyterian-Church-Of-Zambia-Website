// Messages from the church's server (T35): what the phone tells the server and when, where a
// tapped message goes, and the words around the switches.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PUSH_KEY, PUSH_SENT_KEY, RESEND_AFTER_MS, cleanChoice, emptyChoice, needsSending, pushNote, registration, routeForPush, showInvite,
} from "../src/lib/push.js";
import { phonesLine } from "../src/lib/staffContent.js";
import { keysToRemove } from "../src/lib/wipe.js";

const TOKEN = "fcm-token:" + "x".repeat(140);

test("a saved choice is made safe, and starts with everything off", () => {
  assert.deepEqual(emptyChoice(), { live: false, notices: false, card: "" });
  assert.deepEqual(cleanChoice(null), emptyChoice());
  assert.deepEqual(cleanChoice({ live: "yes", notices: true, card: "maybe" }), { live: false, notices: true, card: "" });
  assert.deepEqual(cleanChoice({ live: true, notices: false, card: "later" }), { live: true, notices: false, card: "later" });
});

test("the server is told the branch and the switches, and nothing is on without a branch", () => {
  const choice = { live: true, notices: true, card: "on" };
  assert.deepEqual(registration({ token: TOKEN, branch: "alpha", choice, staff: false }),
    { token: TOKEN, branch: "alpha", live: true, notices: true, staff: false });
  assert.deepEqual(registration({ token: TOKEN, branch: "", choice, staff: true }),
    { token: TOKEN, branch: "", live: false, notices: false, staff: true });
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
  assert.equal(needsSending(last, { ...next, token: TOKEN + "y" }, now), true, "a new address");
  assert.equal(needsSending(last, { ...next, staff: true }, now), true, "signed in as staff");
  // Everything off: the server is told once, so it forgets the phone, and then left alone.
  const off = { ...next, live: false };
  assert.equal(needsSending(last, off, now), true);
  assert.equal(needsSending({ ...off, at: now - 2 * RESEND_AFTER_MS }, off, now), false);
  assert.equal(needsSending(null, off, now), false, "never registered, nothing on: no call");
  assert.equal(needsSending(null, { ...next, token: null }, now), false, "no address: no call");
});

test("a tapped message opens Today, the notice, or the post", () => {
  assert.deepEqual(routeForPush({ open: "live", branch: "alpha" }), { pathname: "/" });
  assert.deepEqual(routeForPush({ open: "notice", branch: "alpha", id: "12" }), { pathname: "/notices", params: { open: "12" } });
  assert.deepEqual(routeForPush({ open: "posts", scope: "national" }), { pathname: "/staff/posts", params: { scope: "national" } });
  // A post is opened by the post reminders' handler while the app runs; here only on a cold start.
  assert.equal(routeForPush({ postId: "7", scope: "alpha" }), null);
  assert.deepEqual(routeForPush({ postId: "7", scope: "alpha" }, { cold: true }), { pathname: "/staff/post", params: { scope: "alpha", id: "7" } });
  for (const bad of [null, "live", {}, { open: "notice", id: "../x" }, { open: "live", branch: "A B" }, { open: "posts", scope: "x/../y" },
    { postId: "7; drop", scope: "alpha" }, { open: "elsewhere" }]) {
    assert.equal(routeForPush(bad, { cold: true }), null, JSON.stringify(bad));
  }
});

test("the words under the switches say what is wrong, if anything", () => {
  assert.match(pushNote({ available: false }), /can't receive messages from your branch yet\./);
  assert.match(pushNote({ available: true, permission: "denied" }), /phone's settings/);
  assert.match(pushNote({ available: true, permission: "granted", failed: true }), /couldn't reach the church's server/);
  assert.equal(pushNote({ available: true, permission: "granted" }),
    "Only this phone's notification address, your branch and these two choices are sent to the church's server.");
});

test("Today's card shows once, only where it can work", () => {
  const base = { choice: emptyChoice(), available: true, permission: "prompt", branch: "alpha" };
  assert.equal(showInvite(base), true);
  assert.equal(showInvite({ ...base, choice: { ...emptyChoice(), card: "later" } }), false);
  assert.equal(showInvite({ ...base, choice: { ...emptyChoice(), live: true } }), false);
  assert.equal(showInvite({ ...base, available: false }), false);
  assert.equal(showInvite({ ...base, available: null }), false, "not while checking");
  assert.equal(showInvite({ ...base, permission: "denied" }), false);
  assert.equal(showInvite({ ...base, branch: "" }), false);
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
