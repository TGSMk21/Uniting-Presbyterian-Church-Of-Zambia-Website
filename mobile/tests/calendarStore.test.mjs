import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryPrefs, readJSON } from "../src/lib/storage.js";
import { readAdded, toggleAdded, toggleId, writeAdded } from "../src/lib/calendarStore.js";
import { needsBatteryGuide } from "../src/lib/phoneMake.js";

test("toggleId adds and removes, as strings", () => {
  assert.deepEqual(toggleId([], 7), ["7"]);
  assert.deepEqual(toggleId(["7"], 7), []);
  assert.deepEqual(toggleId(["7"], "8"), ["7", "8"]);
});

test("added events persist on the phone and survive a bad stored value", async () => {
  const prefs = memoryPrefs();
  assert.deepEqual(await readAdded(prefs), []);
  let list = await toggleAdded(prefs, 7);
  assert.deepEqual(list, ["7"]);
  list = await toggleAdded(prefs, 8);
  assert.deepEqual(list, ["7", "8"]);
  assert.deepEqual(await readAdded(memoryPrefs({ "upcz.addedEvents": "{oops" })), []);
  prefs.store["upcz.addedEvents"] = JSON.stringify({ nope: true });
  assert.deepEqual(await readAdded(prefs), []);
  await writeAdded(prefs, ["1", "2"]);
  assert.deepEqual(await readAdded(prefs), ["1", "2"]);
});

test("phones that limit background reminders are detected from the user agent", () => {
  assert.equal(needsBatteryGuide("TECNO"), true);
  assert.equal(needsBatteryGuide("Infinix"), true);
  assert.equal(needsBatteryGuide("Xiaomi"), true);
  assert.equal(needsBatteryGuide("Redmi"), true);
  assert.equal(needsBatteryGuide("samsung"), false);
  assert.equal(needsBatteryGuide("google"), false);
  assert.equal(needsBatteryGuide(""), false);
});

// --- Phone calendar: the platform's calendar is passed in, so the steps can be checked here ---
import { addToPhoneCalendar, eventTimes, removeFromPhoneCalendar } from "../src/lib/calendarStore.js";

function fakeCalendar({ granted = true, createId = "77", throwOnCreate = false, available = true } = {}) {
  const calls = [];
  return {
    calls,
    available,
    permission: async () => { calls.push(["permission"]); return granted; },
    create: async (details) => { calls.push(["create", details]); if (throwOnCreate) throw new Error("x"); return createId; },
    remove: async (id) => { calls.push(["remove", id]); },
  };
}

const EVENT = { id: 42, title: "Harvest service", date: "2026-11-22", start_time: "10:00:00", end_time: "12:00:00", location: "Church grounds", details: "Bring a chair" };

test("eventTimes reads Zambian time (UTC+02:00 all year)", () => {
  const { start, end } = eventTimes({ date: "2026-11-22", start_time: "10:00:00", end_time: "12:00:00" });
  assert.equal(start, Date.parse("2026-11-22T08:00:00Z"));
  assert.equal(end, Date.parse("2026-11-22T10:00:00Z"));
});

test("eventTimes: missing/invalid end is start + 1h; missing start is 09:00", () => {
  const base = eventTimes({ date: "2026-11-22", start_time: "10:00:00" });
  assert.equal(base.end, base.start + 60 * 60 * 1000);
  const backwards = eventTimes({ date: "2026-11-22", start_time: "10:00:00", end_time: "09:00:00" });
  assert.equal(backwards.end, backwards.start + 60 * 60 * 1000);
  const noStart = eventTimes({ date: "2026-11-22" });
  assert.equal(noStart.start, Date.parse("2026-11-22T07:00:00Z")); // 09:00 in Zambia
});

test("addToPhoneCalendar with permission creates the event in Zambian time and stores its id", async () => {
  const prefs = memoryPrefs();
  const calendar = fakeCalendar();
  assert.equal(await addToPhoneCalendar(EVENT, prefs, calendar), "added");
  const [, details] = calendar.calls.find(([name]) => name === "create");
  assert.ok(details.startDate instanceof Date);
  assert.equal(details.startDate.getTime(), Date.parse("2026-11-22T08:00:00Z"));
  assert.equal(details.endDate.getTime(), Date.parse("2026-11-22T10:00:00Z"));
  assert.equal(details.notes, "Bring a chair");
  assert.equal(details.title, "Harvest service");
  assert.equal(details.location, "Church grounds");
  assert.equal(details.timeZone, "Africa/Lusaka");
  assert.equal(await readJSON(prefs, "upcz.cal.42", null), "77");
});

test("addToPhoneCalendar: permission refused returns denied, creates nothing, stores nothing", async () => {
  const prefs = memoryPrefs();
  const calendar = fakeCalendar({ granted: false });
  assert.equal(await addToPhoneCalendar(EVENT, prefs, calendar), "denied");
  assert.equal(calendar.calls.some(([name]) => name === "create"), false);
  assert.equal(await readJSON(prefs, "upcz.cal.42", null), null);
});

test("addToPhoneCalendar: a failing create returns failed", async () => {
  const prefs = memoryPrefs();
  assert.equal(await addToPhoneCalendar(EVENT, prefs, fakeCalendar({ throwOnCreate: true })), "failed");
  assert.equal(await readJSON(prefs, "upcz.cal.42", null), null);
});

test("addToPhoneCalendar without a phone calendar returns unavailable and asks nothing", async () => {
  const calendar = fakeCalendar({ available: false });
  assert.equal(await addToPhoneCalendar(EVENT, memoryPrefs(), calendar), "unavailable");
  assert.equal(calendar.calls.length, 0);
  assert.equal(await addToPhoneCalendar(EVENT, memoryPrefs(), null), "unavailable");
});

test("removeFromPhoneCalendar deletes the stored entry and always forgets the key", async () => {
  const prefs = memoryPrefs({ "upcz.cal.42": JSON.stringify("77") });
  const calendar = fakeCalendar();
  await removeFromPhoneCalendar(EVENT, prefs, calendar);
  assert.deepEqual(calendar.calls, [["remove", "77"]]);
  assert.equal(await readJSON(prefs, "upcz.cal.42", null), null);

  const prefs2 = memoryPrefs({ "upcz.cal.42": JSON.stringify("77") });
  const bad = fakeCalendar();
  bad.remove = async () => { throw new Error("already deleted"); };
  await removeFromPhoneCalendar(EVENT, prefs2, bad);
  assert.equal(await readJSON(prefs2, "upcz.cal.42", null), null);
});
