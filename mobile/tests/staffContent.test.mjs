// Staff notices and events in the app (T28): the checks match the server's own rules,
// so a form the app accepts is one the API accepts too.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GONE, NOT_ALLOWED, NOT_LOADED, NOT_SAVED, OFFLINE_LIST, OFFLINE_SAVE, PHOTO_SIDE, SIGNED_OUT,
  emptyEvent, emptyNotice, eventErrors, eventForm, eventPayload, eventsPath, hhmm, loadProblem, manageableBranches,
  noticeErrors, noticeForm, noticePayload, noticeState, noticesPath, pageOf, photosPath, sameForm, saveProblem, shortDate, shrinkTo,
} from "../src/lib/staffContent.js";
import { createStaffClient } from "../src/lib/staff.js";

const today = "2026-12-17";

test("a person's own branch comes first, then the rest by name", () => {
  const me = {
    branch: { slug: "kabwata", name: "Kabwata" },
    content_branches: [{ slug: "chilanga", name: "Chilanga" }, { slug: "kabwata", name: "Kabwata" }, { slug: "avondale", name: "Avondale" }],
  };
  assert.deepEqual(manageableBranches(me).map((b) => b.slug), ["kabwata", "avondale", "chilanga"]);
  assert.deepEqual(manageableBranches({ content_branches: [] }), []);
  assert.deepEqual(manageableBranches(null), []);
});

test("addresses are the dashboard's own staff addresses", () => {
  assert.equal(noticesPath("chilanga"), "/staff/chilanga/announcements/");
  assert.equal(noticesPath("chilanga", 7), "/staff/chilanga/announcements/7/");
  assert.equal(eventsPath("chilanga", "12"), "/staff/chilanga/activities/12/");
  assert.equal(photosPath("chilanga", 12), "/staff/chilanga/activities/12/photos/");
  assert.equal(photosPath("chilanga", 12, 3), "/staff/chilanga/activities/12/photos/3/");
  assert.equal(noticesPath("a b"), "/staff/a%20b/announcements/");
});

test("where a notice stands for members today", () => {
  const n = (o) => ({ starts_on: today, ends_on: null, is_pinned: false, ...o });
  assert.equal(noticeState(n({}), today).key, "showing");
  assert.equal(noticeState(n({}), today).label, "Showing now");
  assert.equal(noticeState(n({ is_pinned: true }), today).key, "pinned");
  assert.equal(noticeState(n({ starts_on: "2026-12-20" }), today).key, "waiting");
  assert.equal(noticeState(n({ starts_on: "2026-12-20" }), today).label, "Shows from Sun 20 Dec");
  assert.equal(noticeState(n({ starts_on: "2027-01-03" }), today).label, "Shows from Sun 3 Jan 2027");
  assert.equal(noticeState(n({ starts_on: "2026-12-01", ends_on: "2026-12-16" }), today).key, "ended");
  assert.equal(noticeState(n({ ends_on: today }), today).key, "showing", "the last day still shows");
  assert.match(noticeState(n({ ends_on: "2026-12-24" }), today).label, /^Showing until/);
});

test("a notice needs a title, words and a first day; the last day can't come first", () => {
  assert.deepEqual(Object.keys(noticeErrors(emptyNotice(today))).sort(), ["body", "title"]);
  const good = { ...emptyNotice(today), title: "Choir practice", body: "Thursday at 18:00." };
  assert.deepEqual(noticeErrors(good), {});
  assert.equal(noticeErrors({ ...good, ends_on: "2026-12-10" }).ends_on, "The last day can't be before the first day.");
  assert.ok(noticeErrors({ ...good, title: "x".repeat(201) }).title);
  assert.ok(noticeErrors({ ...good, body: "x".repeat(2001) }).body);
  assert.ok(noticeErrors({ ...good, starts_on: "" }).starts_on);
  assert.ok(noticeErrors({ ...good, title: "   " }).title, "spaces alone are not a title");
});

test("a notice is sent trimmed, with no last day as null", () => {
  assert.deepEqual(noticePayload({ title: " Choir ", body: " Words ", starts_on: today, ends_on: "", is_pinned: true }), {
    title: "Choir", body: "Words", starts_on: today, ends_on: null, is_pinned: true, send_to_phones: false,
  });
  const loaded = noticeForm({ id: 1, title: "T", body: "B", starts_on: today, ends_on: null, is_pinned: false });
  assert.deepEqual(loaded, { title: "T", body: "B", starts_on: today, ends_on: "", is_pinned: false, send_to_phones: false });
  // A new notice goes to members' phones unless turned off (T35).
  assert.equal(emptyNotice(today).send_to_phones, true);
  assert.equal(noticePayload({ ...emptyNotice(today), title: "T", body: "B" }).send_to_phones, true);
  assert.ok(sameForm(loaded, { ...loaded }));
  assert.ok(!sameForm(loaded, { ...loaded, is_pinned: true }));
});

test("an event needs every field, and ends after it starts, as the server says", () => {
  const good = { title: "Harvest", date: today, start_time: "09:00", end_time: "12:30", location: "Church hall", details: "Bring produce." };
  assert.deepEqual(eventErrors(good), {});
  assert.deepEqual(Object.keys(eventErrors(emptyEvent(today))).sort(), ["details", "end_time", "location", "start_time", "title"]);
  assert.equal(eventErrors({ ...good, end_time: "09:00" }).end_time, "The end time must be after the start time.");
  assert.equal(eventErrors({ ...good, end_time: "08:00" }).end_time, "The end time must be after the start time.");
  assert.ok(eventErrors({ ...good, start_time: "25:00" }).start_time);
  assert.ok(eventErrors({ ...good, location: "x".repeat(301) }).location);
});

test("event times come from the server with seconds and go back without", () => {
  assert.equal(hhmm("18:30:00"), "18:30");
  assert.equal(hhmm("7:30"), "");
  assert.equal(hhmm(null), "");
  const form = eventForm({ title: "T", date: today, start_time: "09:00:00", end_time: "10:15:00", location: "Hall", details: "D", photos: [] });
  assert.equal(form.start_time, "09:00");
  assert.deepEqual(eventPayload({ ...form, title: " T " }), { title: "T", date: today, start_time: "09:00", end_time: "10:15", location: "Hall", details: "D" });
});

test("the server's answers become plain messages, on the right fields", () => {
  assert.equal(saveProblem(0, null).message, OFFLINE_SAVE);
  assert.deepEqual(saveProblem(401, null), { message: SIGNED_OUT, fields: {}, signedOut: true });
  assert.equal(saveProblem(403, { detail: "You can't manage this branch's content." }).message, NOT_ALLOWED);
  assert.equal(saveProblem(404, null).message, GONE);
  assert.equal(saveProblem(500, null).message, NOT_SAVED);
  const fields = saveProblem(400, { end_time: ["The end time must be after the start time."], title: ["This field may not be blank."] });
  assert.equal(fields.fields.end_time, "The end time must be after the start time.");
  assert.equal(fields.message, "Please check the highlighted fields.");
  assert.equal(saveProblem(400, { non_field_errors: ["Not allowed today."] }).message, "Not allowed today.");
  assert.equal(saveProblem(400, { image: ["Each one can have up to 12 photos. Remove one first."] }).fields.image, "Each one can have up to 12 photos. Remove one first.");
  assert.equal(loadProblem(0).message, OFFLINE_LIST);
  assert.equal(loadProblem(401).signedOut, true);
  assert.equal(loadProblem(502).message, NOT_LOADED);
});

test("photos are shrunk to the website's size, keeping their shape", () => {
  assert.deepEqual(shrinkTo(4000, 3000), { width: PHOTO_SIDE, height: 1200 });
  assert.deepEqual(shrinkTo(3000, 4000), { width: 1200, height: PHOTO_SIDE });
  assert.equal(shrinkTo(1200, 900), null, "small photos are left alone");
  assert.equal(shrinkTo(0, 0), null);
});

test("short dates read the same on every phone", () => {
  assert.equal(shortDate("2026-12-17", 2026), "Thu 17 Dec");
  assert.equal(shortDate("2027-02-28", 2026), "Sun 28 Feb 2027");
  assert.equal(shortDate("2026-13-01", 2026), "", "no thirteenth month");
  assert.equal(shortDate("2026-02-31", 2026), "", "no 31 February");
  assert.equal(shortDate("", 2026), "");
  assert.equal(shortDate("17/12/2026", 2026), "");
});

test("a list page is read from the API's pages", () => {
  assert.deepEqual(pageOf({ count: 1, next: "http://x/?page=2", results: [{ id: 1 }] }), { results: [{ id: 1 }], next: true });
  assert.deepEqual(pageOf([{ id: 2 }]), { results: [{ id: 2 }], next: false });
  assert.deepEqual(pageOf(null), { results: [], next: false });
});

test("a photo is sent as a form, with no JSON content type, carrying the session", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("/app/staff/refresh/")) {
      const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const access = `${part({ alg: "HS256" })}.${part({ exp: Math.floor(Date.now() / 1000) + 900 })}.sig`;
      return { status: 200, json: async () => ({ access, refresh: "next" }) };
    }
    return { status: 201, json: async () => ({ photos: [{ id: 1 }] }) };
  };
  const data = new Map([["upcz.staff.refresh", "secret"]]);
  const store = { get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async (k) => void data.delete(k) };
  const client = createStaffClient({ store, fetchImpl, base: "https://api.test/api" });
  const form = new FormData();
  form.append("image", new Blob(["x"], { type: "image/jpeg" }), "photo.jpg");
  const answer = await client.request(photosPath("chilanga", 4), { method: "POST", body: form });
  assert.equal(answer.status, 201);
  const sent = calls.at(-1);
  assert.equal(sent.url, "https://api.test/api/staff/chilanga/activities/4/photos/");
  assert.equal(sent.init.body, form, "the form itself is sent, not JSON");
  assert.equal(sent.init.headers["content-type"], undefined);
  assert.match(sent.init.headers.authorization, /^Bearer /);
});
