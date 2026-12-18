// Posts for Facebook and WhatsApp in the staff app (T33): the checks match the server's own
// rules, times are Zambia's on every phone, and reminders go only to the person who planned.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COPIED_FOR_FACEBOOK, EMPTY, NATIONAL, TABS, emptyPost, isPostScope, listPath, pictureName, pictureType, plannedFor, plannedParts,
  plannedTooEarly, postErrors, postForm, postFromReminder, postPayload, postPlaces, postReminderId, postReminderPlan, postSummary,
  postsPath, reconcilePostReminders, stageLabel, stepProblem, tabOf, wentOutOn, whenLine, whenText, wordsFor, zambiaToday,
} from "../src/lib/socialPosts.js";

const NOW = new Date("2026-12-18T08:00:00Z"); // 10:00 in Lusaka

function post(extra = {}) {
  return {
    id: 7, title: "Youth day", source: "From an event", facebook_text: "Youth day on Saturday.", whatsapp_text: "*Youth day*",
    link: "", picture: "", picture_from: "", status: "draft", stage: "draft", planned_for: null, planned_by_me: false,
    posted_whatsapp_at: null, posted_facebook_at: null, approved_by_name: "", ...extra,
  };
}

test("addresses are the dashboard's, for a branch or the national church", () => {
  assert.equal(postsPath("alpha"), "/staff/alpha/posts/");
  assert.equal(postsPath("alpha", 12), "/staff/alpha/posts/12/");
  assert.equal(postsPath("alpha", 12, "send-back"), "/staff/alpha/posts/12/send-back/");
  assert.equal(postsPath(NATIONAL, null, "reminders"), "/staff/national/posts/reminders/");
  assert.equal(listPath("alpha", "posted"), "/staff/alpha/posts/?tab=posted");
  assert.equal(listPath("alpha", "nonsense"), "/staff/alpha/posts/?tab=drafts");
  assert.equal(isPostScope("st-andrews"), true);
  assert.equal(isPostScope("../me"), false);
});

test("tabs and stages read as on the website", () => {
  assert.deepEqual(TABS.map((tab) => tab.value), ["drafts", "waiting", "approved", "posted"]);
  assert.equal(tabOf("waiting"), "waiting");
  assert.equal(tabOf(undefined), "drafts");
  for (const tab of TABS) assert.match(EMPTY[tab.value], /\.$/);
  assert.deepEqual(stageLabel("missed"), { text: "Missed", tone: "danger" });
  assert.deepEqual(stageLabel("unknown"), { text: "Draft", tone: "neutral" });
});

test("the places list puts the person's own branch first, then the national church", () => {
  const me = {
    branch: { slug: "beta" },
    post_branches: [
      { slug: "alpha", name: "Alpha", may_approve: true },
      { slug: NATIONAL, name: "The national church", may_approve: true },
      { slug: "beta", name: "Beta", may_approve: true },
      { slug: "Bad Slug", name: "Broken" },
    ],
  };
  assert.deepEqual(postPlaces(me).map((row) => row.slug), ["beta", NATIONAL, "alpha"]);
  assert.deepEqual(postPlaces({}), []);
});

test("times are Zambia's, whatever the phone's own time zone", () => {
  assert.equal(whenText("2026-12-19T12:00:00Z", NOW), "Saturday 19 December, 14:00");
  assert.equal(whenText("2027-01-02T22:30:00Z", NOW), "Sunday 3 January 2027, 00:30");
  assert.equal(whenText("", NOW), "");
  assert.equal(whenText("not a time", NOW), "");
  assert.deepEqual(plannedParts("2026-12-19T22:15:00Z"), { date: "2026-12-20", time: "00:15" });
  assert.deepEqual(plannedParts(null), { date: "", time: "" });
  assert.equal(plannedFor("2026-12-19", "14:00"), "2026-12-19T14:00:00+02:00");
  assert.equal(plannedFor("2026-02-30", "14:00"), null);
  assert.equal(plannedFor("2026-12-19", "25:00"), null);
  assert.equal(zambiaToday(new Date("2026-12-18T23:30:00Z")), "2026-12-19");
  // Round trip: what the pickers show is what is sent back.
  const parts = plannedParts(plannedFor("2026-12-24", "18:30"));
  assert.deepEqual(parts, { date: "2026-12-24", time: "18:30" });
});

test("list lines and the post's own line say where it stands", () => {
  assert.equal(postSummary(post(), NOW), "From an event");
  assert.equal(postSummary(post({ planned_for: "2026-12-19T12:00:00Z" }), NOW), "From an event · Saturday 19 December, 14:00");
  const both = post({ stage: "posted", posted_whatsapp_at: "x", posted_facebook_at: "y" });
  assert.equal(wentOutOn(both), "WhatsApp and Facebook");
  assert.equal(postSummary(both, NOW), "From an event · Posted on WhatsApp and Facebook");
  assert.equal(whenLine(post(), NOW), "No day or time yet");
  assert.equal(
    whenLine(post({ stage: "missed", planned_for: "2026-12-17T12:00:00Z", approved_by_name: "Mary Banda" }), NOW),
    "Was planned for Thursday 17 December, 14:00 · Approved by Mary Banda",
  );
  assert.equal(whenLine(post({ stage: "planned", planned_for: "2026-12-19T12:00:00Z" }), NOW), "Goes out Saturday 19 December, 14:00");
});

test("the words to share carry the link once", () => {
  assert.equal(wordsFor(post(), "whatsapp"), "*Youth day*");
  assert.equal(wordsFor(post({ link: "https://upcz.org/b" }), "facebook"), "Youth day on Saturday.\n\nhttps://upcz.org/b");
  assert.equal(wordsFor(post({ link: "https://upcz.org/b", whatsapp_text: "Come https://upcz.org/b" }), "whatsapp"), "Come https://upcz.org/b");
  assert.equal(wordsFor(post({ facebook_text: "  " }), "facebook"), "");
  assert.equal(COPIED_FOR_FACEBOOK, "The words are copied. Paste them in Facebook.");
});

test("the saved picture gets a safe name and the right type", () => {
  assert.equal(pictureName(post({ picture: "https://cdn.example/social_posts/abc.PNG?x=1" })), "post-7.png");
  assert.equal(pictureName(post({ picture: "https://i.ytimg.com/vi/abc/hqdefault.jpg" })), "post-7.jpg");
  assert.equal(pictureName(post({ id: "12/../x", picture: "https://x/a.webp" })), "post-NaN.webp");
  assert.equal(pictureName(post({ picture: "https://x/../../etc/passwd" })), "post-7.jpg");
  assert.equal(pictureType("post-7.png"), "image/png");
  assert.equal(pictureType("post-7.webp"), "image/webp");
  assert.equal(pictureType("post-7.jpg"), "image/jpeg");
});

test("the form checks what the server checks", () => {
  assert.deepEqual(Object.keys(postErrors(emptyPost())).sort(), ["facebook_text", "title"]);
  const good = { ...emptyPost(), title: "  Youth   day ", whatsapp_text: "Come\r\n" };
  assert.deepEqual(postErrors(good), {});
  assert.deepEqual(postPayload(good), { title: "Youth day", facebook_text: "", whatsapp_text: "Come", link: "", planned_for: null });
  assert.ok(postErrors({ ...good, link: "upcz.org" }).link);
  assert.ok(postErrors({ ...good, link: "https://upcz.org/a b" }).link);
  assert.deepEqual(postErrors({ ...good, link: "http://localhost:3100/b" }), {});
  assert.ok(postErrors({ ...good, date: "2026-12-19" }).planned_for);
  assert.ok(postErrors({ ...good, whatsapp_text: "x".repeat(2001) }).whatsapp_text);
  for (const message of Object.values(postErrors({ ...emptyPost(), link: "x", date: "2026-12-19" }))) assert.match(message, /\.$/);
  const planned = postPayload({ ...good, date: "2026-12-19", time: "14:00" });
  assert.equal(planned.planned_for, "2026-12-19T14:00:00+02:00");
});

test("a past time is refused only when it is newly chosen", () => {
  const form = { ...emptyPost(), date: "2026-12-18", time: "08:00" }; // 06:00 UTC, before NOW
  assert.equal(plannedTooEarly(form, null, NOW), true);
  assert.equal(plannedTooEarly(form, { ...form }, NOW), false);
  assert.equal(plannedTooEarly({ ...form, time: "12:00" }, null, NOW), false);
  assert.equal(plannedTooEarly(emptyPost(), null, NOW), false);
});

test("an editing form starts from the post", () => {
  const form = postForm(post({ planned_for: "2026-12-19T12:00:00Z", link: "https://upcz.org/b" }));
  assert.deepEqual(form, {
    title: "Youth day", facebook_text: "Youth day on Saturday.", whatsapp_text: "*Youth day*", link: "https://upcz.org/b",
    date: "2026-12-19", time: "14:00",
  });
});

test("step problems are one full sentence", () => {
  assert.match(stepProblem(0, null), /offline/);
  assert.equal(stepProblem(409, { detail: "Only an approved post can go out. Send it to the minister first." }),
    "Only an approved post can go out. Send it to the minister first.");
  assert.equal(stepProblem(400, { note: ["Please say what to change."] }), "Please say what to change.");
  for (const status of [0, 401, 403, 404, 500]) assert.match(stepProblem(status, null), /[.?]$/);
});

test("reminders: only the person's own planned posts still to go out, at the planned time", () => {
  const mine = post({ id: 1, status: "approved", planned_by_me: true, planned_for: "2026-12-19T12:00:00Z" });
  const draft = post({ id: 2, planned_by_me: true, planned_for: "2026-12-20T12:00:00Z" });
  const plans = postReminderPlan([
    mine,
    draft,
    post({ id: 3, planned_by_me: false, planned_for: "2026-12-19T12:00:00Z" }),
    post({ id: 4, planned_by_me: true, planned_for: "2026-12-17T12:00:00Z" }),
    post({ id: 5, planned_by_me: true, planned_for: "2026-12-19T12:00:00Z", posted_facebook_at: "x" }),
  ], "alpha", NOW);
  assert.deepEqual(plans.map((plan) => plan.id), ["upcz-post-alpha-1", "upcz-post-alpha-2"]);
  assert.equal(plans[0].at.toISOString(), "2026-12-19T12:00:00.000Z");
  assert.equal(plans[0].title, "Time to post: Youth day");
  assert.match(plans[0].body, /Post to WhatsApp or Post to Facebook/);
  assert.match(plans[1].body, /hasn't been approved yet/);
  assert.deepEqual(plans[0].data, { postId: "1", scope: "alpha", planned_for: "2026-12-19T12:00:00Z" });
});

test("reminders keep in step: gone and moved ones change, others are left alone", () => {
  const plans = postReminderPlan([
    post({ id: 1, planned_by_me: true, planned_for: "2026-12-19T12:00:00Z" }),
    post({ id: 2, planned_by_me: true, planned_for: "2026-12-21T12:00:00Z" }),
  ], "alpha", NOW);
  const pending = [
    { id: postReminderId("alpha", 1), extra: { scope: "alpha", postId: "1", planned_for: "2026-12-19T12:00:00Z" } },
    { id: postReminderId("alpha", 2), extra: { scope: "alpha", postId: "2", planned_for: "2026-12-20T12:00:00Z" } },
    { id: postReminderId("alpha", 9), extra: { scope: "alpha", postId: "9", planned_for: "2026-12-20T12:00:00Z" } },
    { id: postReminderId("beta", 4), extra: { scope: "beta", postId: "4", planned_for: "2026-12-20T12:00:00Z" } },
    { id: "upcz-ev5-day", extra: { eventId: "5", branchSlug: "alpha" } },
  ];
  const { cancel, schedule } = reconcilePostReminders(pending, plans, "alpha");
  assert.deepEqual(cancel, ["upcz-post-alpha-2", "upcz-post-alpha-9"]);
  assert.deepEqual(schedule.map((plan) => plan.id), ["upcz-post-alpha-2"]);
});

test("opening a reminder opens its post, and nothing else", () => {
  assert.deepEqual(postFromReminder({ postId: "12", scope: "alpha" }), { id: "12", scope: "alpha" });
  assert.equal(postFromReminder({ postId: "12/../1", scope: "alpha" }), null);
  assert.equal(postFromReminder({ postId: "12", scope: "../x" }), null);
  assert.equal(postFromReminder({ eventId: "3" }), null);
});

// --- Facebook posting by itself (T34) ---------------------------------------------------------
import { facebookHandles, facebookNote } from "../src/lib/socialPosts.js";

test("Facebook handles a post planned on the page or already posted there", () => {
  assert.equal(facebookHandles({ facebook_state: "scheduled" }), true);
  assert.equal(facebookHandles({ facebook_state: "published" }), true);
  assert.equal(facebookHandles({ facebook_state: "failed" }), false);
  assert.equal(facebookHandles({}), false);
});

test("a post's screen says how it stands with Facebook", () => {
  assert.deepEqual(facebookNote({ facebook_state: "scheduled", planned_for: "2026-12-19T12:00:00Z" }, NOW),
    { tone: "done", text: `Facebook posts it by itself, ${whenText("2026-12-19T12:00:00Z", NOW)}. Nothing to do on Facebook.`, url: "" });
  assert.deepEqual(facebookNote({ facebook_state: "published", facebook_url: "https://www.facebook.com/1_2" }),
    { tone: "done", text: "Facebook posted it by itself.", url: "https://www.facebook.com/1_2" });
  assert.equal(facebookNote({ facebook_state: "published", facebook_url: "intent://x" }).url, "");
  assert.deepEqual(facebookNote({ facebook_state: "failed", facebook_problem: "Facebook didn't take this post." }),
    { tone: "problem", text: "Facebook didn't take this post.", url: "" });
  assert.equal(facebookNote({ facebook_state: "failed", facebook_problem: "x", posted_facebook_at: "2026-12-18T08:00:00Z" }), null);
  assert.equal(facebookNote({ facebook_state: "" }), null);
});

test("list rows say which posts Facebook posts by itself", () => {
  const post = { source: "From a notice", stage: "planned", planned_for: "2026-12-19T12:00:00Z" };
  assert.match(postSummary({ ...post, facebook_state: "scheduled" }, NOW), / · Facebook posts it by itself$/);
  assert.match(postSummary({ ...post, facebook_problem: "x" }, NOW), / · Share on Facebook from the phone$/);
});

test("reminders leave Facebook out when Facebook posts it by itself", () => {
  const base = { planned_by_me: true, planned_for: "2026-12-19T12:00:00Z", status: "approved", title: "Choir" };
  const [both] = postReminderPlan([{ ...base, id: 1, whatsapp_text: "Come", facebook_state: "scheduled" }], "alpha", NOW);
  assert.equal(both.body, "Facebook posts it by itself. Open it and tap Post to WhatsApp.");
  assert.deepEqual(postReminderPlan([{ ...base, id: 2, whatsapp_text: "", facebook_state: "scheduled" }], "alpha", NOW), []);
  const [plain] = postReminderPlan([{ ...base, id: 3, whatsapp_text: "Come", facebook_state: "" }], "alpha", NOW);
  assert.equal(plain.body, "Open it and tap Post to WhatsApp or Post to Facebook.");
});
