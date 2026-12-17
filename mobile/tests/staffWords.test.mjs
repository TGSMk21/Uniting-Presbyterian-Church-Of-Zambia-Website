// Staff sermons and daily messages in the app (T29): the checks match the server's own
// rules, so a form the app accepts is one the API accepts too.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOOKUP_NOT_FOUND, LOOKUP_OFFLINE, LOOKUP_UNAVAILABLE, MESSAGE_FILTERS, MESSAGE_TEXT_MAX, SERMON_TITLE_MAX,
  dayLabel, emptyMessage, emptySermon, lookupAnswer, lookupPath, messageActions, messageErrors, messageForm, messagePayload,
  messageState, messagesPath, ministersPath, sermonErrors, sermonForm, sermonPayload, sermonState, sermonsPath, videoIdFrom,
  withDetails, zambiaParts, zambiaStamp, zambiaToday,
} from "../src/lib/staffWords.js";

const today = "2026-12-17";
const VIDEO = "dQw4w9WgXcQ";

test("addresses are the dashboard's own, with the branch and number made safe", () => {
  assert.equal(sermonsPath("alpha"), "/staff/alpha/sermons/");
  assert.equal(sermonsPath("alpha", "7"), "/staff/alpha/sermons/7/");
  assert.equal(lookupPath("alpha", ` https://youtu.be/${VIDEO}?t=3 `), `/staff/alpha/sermons/youtube/?video=${encodeURIComponent(`https://youtu.be/${VIDEO}?t=3`)}`);
  assert.equal(messagesPath("alpha"), "/staff/alpha/messages/");
  assert.equal(messagesPath("alpha", null, "pending_review"), "/staff/alpha/messages/?status=pending_review");
  assert.equal(messagesPath("alpha", 4), "/staff/alpha/messages/4/");
  assert.equal(ministersPath("a/b"), "/staff/a%2Fb/ministers/");
});

test("finds the video in every kind of YouTube link, like the server", () => {
  for (const link of [
    VIDEO, `https://youtu.be/${VIDEO}`, `https://www.youtube.com/watch?v=${VIDEO}&t=30s`, `youtube.com/live/${VIDEO}`,
    `https://m.youtube.com/shorts/${VIDEO}`, `https://www.youtube.com/embed/${VIDEO}`, `  ${VIDEO}  `,
  ]) {
    assert.equal(videoIdFrom(link), VIDEO, link);
  }
  for (const link of ["", "hello", "https://vimeo.com/123", `https://evil.example/watch?v=${VIDEO}`, `ftp://youtu.be/${VIDEO}`,
    "https://www.youtube.com/watch?v=short", "https://www.youtube.com/channel/UCabc", null]) {
    assert.equal(videoIdFrom(link), "", String(link));
  }
});

test("times are Zambia's, whatever the phone's time zone", () => {
  assert.deepEqual(zambiaParts("2026-12-13T07:04:00Z"), { day: "2026-12-13", time: "09:04" });
  assert.deepEqual(zambiaParts("2026-12-13T23:30:00+00:00"), { day: "2026-12-14", time: "01:30" });
  assert.deepEqual(zambiaParts("2026-12-13T10:00:00+02:00"), { day: "2026-12-13", time: "10:00" });
  assert.equal(zambiaParts(""), null);
  assert.equal(zambiaParts("not a date"), null);
  assert.equal(zambiaStamp("2026-12-13", "10:00"), "2026-12-13T10:00:00+02:00");
  assert.equal(zambiaToday(new Date("2026-12-17T22:30:00Z")), "2026-12-18");
  // There and back again.
  assert.deepEqual(zambiaParts(zambiaStamp("2026-01-01", "00:15")), { day: "2026-01-01", time: "00:15" });
});

test("days read as today, tomorrow, yesterday or a short date", () => {
  assert.equal(dayLabel(today, today), "Today");
  assert.equal(dayLabel("2026-12-18", today), "Tomorrow");
  assert.equal(dayLabel("2026-12-16", today), "Yesterday");
  assert.equal(dayLabel("2026-12-20", today), "Sun 20 Dec");
  assert.equal(dayLabel("2027-01-03", today), "Sun 3 Jan 2027");
  assert.equal(dayLabel("bad", today), "");
});

test("a new sermon needs a real link, a title, a day and a time", () => {
  const form = emptySermon(today);
  assert.deepEqual(Object.keys(sermonErrors(form, true)).sort(), ["title", "video"]);
  assert.deepEqual(sermonErrors({ ...form, video: `https://youtu.be/${VIDEO}`, title: "Grace" }, true), {});
  assert.equal(sermonErrors({ ...form, video: "https://vimeo.com/1", title: "Grace" }, true).video, "Paste the link to a YouTube video.");
  // Changing a sermon never asks for its link.
  assert.deepEqual(sermonErrors({ ...form, title: "Grace" }, false), {});
  assert.ok(sermonErrors({ ...form, title: "Grace", day: "", time: "25:00" }, false).day);
  assert.ok(sermonErrors({ ...form, title: "Grace", time: "25:00" }, false).time);
  assert.ok(sermonErrors({ ...form, title: "x".repeat(SERMON_TITLE_MAX + 1) }, false).title);
  assert.ok(sermonErrors({ ...form, title: "Grace", series: "x".repeat(201) }, false).series);
  assert.ok(sermonErrors({ ...form, title: "Grace", reference_verse: "x".repeat(101) }, false).reference_verse);
  assert.ok(sermonErrors({ ...form, title: "Grace", description: "x".repeat(5001) }, false).description);
});

test("YouTube's details fill the form, in Zambia's time", () => {
  const filled = withDetails(emptySermon(today), {
    title: "Sunday service: the good shepherd", description: "John 10", preached_at: "2026-12-13T07:04:00+00:00",
  });
  assert.equal(filled.title, "Sunday service: the good shepherd");
  assert.equal(filled.description, "John 10");
  assert.equal(filled.day, "2026-12-13");
  assert.equal(filled.time, "09:04");
  // Missing details leave what was there.
  const kept = withDetails({ ...emptySermon(today), title: "Mine" }, { title: "", preached_at: null });
  assert.equal(kept.title, "Mine");
  assert.equal(kept.day, today);
});

test("a sermon is saved with its video only when added, and its time in Zambia's zone", () => {
  const form = { ...emptySermon(today), video: `https://youtu.be/${VIDEO}`, title: " Grace ", day: "2026-12-13", time: "09:30", series: " Ephesians " };
  assert.deepEqual(sermonPayload(form, true), {
    video: VIDEO, title: "Grace", preached_at: "2026-12-13T09:30:00+02:00", series: "Ephesians",
    reference_verse: "", description: "", is_hidden: false,
  });
  assert.equal("video" in sermonPayload(form, false), false);
});

test("a saved sermon opens with its Zambia day and time", () => {
  const form = sermonForm({ title: "Grace", preached_at: "2026-12-13T10:00:00+02:00", series: "", reference_verse: "Eph 2:8", description: "d", is_hidden: true });
  assert.deepEqual(form, { title: "Grace", day: "2026-12-13", time: "10:00", series: "", reference_verse: "Eph 2:8", description: "d", is_hidden: true });
});

test("the list says when a sermon is live or hidden", () => {
  assert.deepEqual(sermonState({ is_live: true, is_hidden: true }), { key: "live", label: "Live now" });
  assert.deepEqual(sermonState({ is_hidden: true }), { key: "hidden", label: "Hidden from members" });
  assert.deepEqual(sermonState({}), { key: "shown", label: "" });
});

test("the YouTube lookup's answers", () => {
  const found = { video_id: VIDEO, state: "found", title: "T" };
  assert.deepEqual(lookupAnswer(200, found), { kind: "found", details: found });
  assert.deepEqual(lookupAnswer(200, { state: "not_found" }), { kind: "not_found", message: LOOKUP_NOT_FOUND });
  assert.deepEqual(lookupAnswer(200, { state: "unavailable" }), { kind: "unavailable", message: LOOKUP_UNAVAILABLE });
  assert.deepEqual(lookupAnswer(400, { video: ["This video is already in your sermons."], sermon: 12 }),
    { kind: "duplicate", message: "This video is already in your sermons.", sermon: 12 });
  assert.deepEqual(lookupAnswer(400, { video: ["Please paste the link to a YouTube video."] }),
    { kind: "bad", message: "Please paste the link to a YouTube video." });
  assert.deepEqual(lookupAnswer(0, null), { kind: "offline", message: LOOKUP_OFFLINE });
  assert.equal(lookupAnswer(401, null).kind, "signed_out");
  assert.equal(lookupAnswer(403, null).kind, "not_allowed");
  assert.equal(lookupAnswer(500, null).kind, "unavailable");
});

test("message filters match the dashboard's tabs", () => {
  assert.deepEqual(MESSAGE_FILTERS.map((f) => f.key), ["", "pending_review", "published"]);
});

test("a message's state, in a few words", () => {
  assert.equal(messageState({ status: "pending_review" }, today).label, "Draft, not on the website");
  assert.equal(messageState({ status: "pending_review", ai_generated: true }, today).label, "AI draft to check");
  assert.equal(messageState({ status: "published", date: today }, today).label, "Published");
  assert.equal(messageState({ status: "published", date: "2026-12-18" }, today).label, "Published, shows from Tomorrow");
  assert.equal(messageState({ status: "published", date: "2026-12-20" }, today).key, "scheduled");
  assert.equal(messageState({ status: "rejected" }, today).key, "rejected");
});

test("a message needs who it's from, a day, a title and the words", () => {
  const form = emptyMessage(today, 3);
  assert.equal(form.minister, "3");
  assert.equal(form.date, today);
  assert.deepEqual(Object.keys(messageErrors(form)).sort(), ["message", "title"]);
  assert.deepEqual(Object.keys(messageErrors(emptyMessage(today))).sort(), ["message", "minister", "title"]);
  const good = { ...form, title: "Peace", message: "Be still." };
  assert.deepEqual(messageErrors(good), {});
  assert.ok(messageErrors({ ...good, date: "" }).date);
  assert.ok(messageErrors({ ...good, message: "x".repeat(MESSAGE_TEXT_MAX + 1) }).message);
  assert.ok(messageErrors({ ...good, verse_text: "x".repeat(2001) }).verse_text);
  assert.ok(messageErrors({ ...good, reference_verse: "x".repeat(101) }).reference_verse);
});

test("a message is saved with the status the button chose", () => {
  const form = { ...emptyMessage(today, 3), title: " Peace ", message: " Be still. ", reference_verse: "Ps 46:10" };
  assert.deepEqual(messagePayload(form, "published"), {
    minister: 3, date: today, title: "Peace", reference_verse: "Ps 46:10", verse_text: "", message: "Be still.", status: "published",
  });
  assert.deepEqual(messageForm({ minister: 3, date: today, title: "Peace", message: "m", reference_verse: "", verse_text: null }),
    { minister: "3", date: today, title: "Peace", reference_verse: "", verse_text: "", message: "m" });
});

test("a message's buttons follow where it stands", () => {
  assert.deepEqual(messageActions("pending_review", true), {
    primary: { label: "Publish", status: "published" }, secondary: { label: "Save as a draft", status: "pending_review" }, turnDown: false,
  });
  assert.equal(messageActions("pending_review", false).secondary.label, "Save the draft");
  assert.equal(messageActions("pending_review", false).turnDown, true);
  assert.equal(messageActions("rejected", false).secondary.label, "Move back to drafts");
  assert.equal(messageActions("rejected", false).turnDown, false);
  assert.deepEqual(messageActions("published", false), {
    primary: { label: "Save changes", status: "published" }, secondary: { label: "Unpublish", status: "pending_review" },
  });
});
