import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryPrefs } from "../src/lib/storage.js";
import { memoryBlobs } from "../src/lib/blobStore.js";
import { createStore } from "../src/lib/store.js";
import { KEEP_KEYS, keysToRemove, wipeLocalData } from "../src/lib/wipe.js";

test("keysToRemove removes personal upcz keys, keeps KEEP_KEYS, and ignores blob and foreign keys", () => {
  const removeExpected = [
    "upcz.profile",
    "upcz.favs",
    "upcz.cal.12",
    "upcz.addedEvents",
    "upcz.readAnnouncements",
    "upcz.greeting",
    "upcz.branches",
    "upcz.firstrun",
    "upcz.cacheV2",
  ];
  const keepExpected = [
    ...KEEP_KEYS,
    "upcz.c.home.chawama",
    "upcz.c.events.chawama",
    "other.app.key",
    "theme",
  ];
  const result = keysToRemove([...removeExpected, ...keepExpected]);
  assert.deepEqual(result, removeExpected);
});

test("wipeLocalData clears personal prefs (greeting memory too), blobs, store and reminders once each", async () => {
  const prefs = memoryPrefs({
    "upcz.profile": '{"name":"Mary"}',
    "upcz.favs": '{"sermons":[]}',
    "upcz.cal.12": "99",
    "upcz.addedEvents": '["12"]',
    "upcz.readAnnouncements": '["1"]',
    "upcz.greeting": '{"morning":2}',
    "upcz.givingPending": '{"token":"t"}',
    "upcz.branches": "[]",
    "upcz.firstrun": "true",
    "upcz.theme": "dark",
    "upcz.reduceMotion": "true",
    "upcz.textSize": "2",
    "upcz.opening": "true",
    "upcz.language": "chewa",
    "unrelated": "keep",
  });
  let blobClearCalls = 0;
  const blobs = { clear: async () => { blobClearCalls += 1; } };
  let storeResetCalls = 0;
  const store = { reset: () => { storeResetCalls += 1; } };
  let cancelRemindersCalls = 0;
  const cancelAllReminders = async () => { cancelRemindersCalls += 1; };

  await wipeLocalData({ prefs, blobs, store, cancelAllReminders });

  assert.deepEqual(Object.keys(prefs.store).sort(), [...KEEP_KEYS, "unrelated"].sort());
  assert.equal(blobClearCalls, 1);
  assert.equal(storeResetCalls, 1);
  assert.equal(cancelRemindersCalls, 1);
});

test("wipeLocalData still clears the rest when one step fails", async () => {
  const prefs = memoryPrefs({ "upcz.profile": "{}" });
  prefs.keys = async () => { throw new Error("blocked"); };
  let cleared = false;
  await wipeLocalData({ prefs, blobs: { clear: async () => { throw new Error("full"); } }, store: { reset: () => { cleared = true; } } });
  assert.equal(cleared, true);
});

test("store.reset clears in-memory entries and notifies subscribers", async () => {
  const blobs = memoryBlobs();
  const store = createStore({
    blobs,
    fetcher: async () => ({ ok: true }),
    apiBase: "https://example.test/api",
  });
  const resource = { key: "home.chawama", path: "/app/home/?branch=chawama", maxAgeMs: 60_000, validate: (d) => Boolean(d?.ok) };
  let notifications = 0;
  store.subscribe(resource.key, () => { notifications += 1; });
  await store.load(resource);
  assert.equal(store.peek(resource.key)?.data?.ok, true);
  const before = notifications;
  store.reset();
  assert.equal(store.peek(resource.key), undefined);
  assert.equal(notifications, before + 1);
});
