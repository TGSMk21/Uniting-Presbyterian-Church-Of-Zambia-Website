import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryPrefs } from "../src/lib/storage.js";
import {
  FAV_KEY, KINDS, applyStale, checkQuery, dateLabel, emptyFavs, hymnFavItem, isFaved,
  messageFavItem, readFavs, sectionLabel, sermonFavItem, toggleFav, verseFavItem,
} from "../src/lib/favourites.js";

const MESSAGE = {
  id: 5,
  title: "Today's word",
  sub: "18 November 2026 · John 3:16",
  branchSlug: "chawama",
  snapshot: { id: 5, title: "Today's word", message: "Full text", reference_verse: "John 3:16", date: "2026-11-18" },
};
const SERMON = {
  id: 7,
  title: "Sunday sermon",
  sub: "16 November 2026 · Psalm 23",
  branchSlug: "chawama",
  snapshot: { id: 7, video_id: "vid1", title: "Sunday sermon" },
};

test("empty favourites have all four kinds", () => {
  assert.deepEqual(Object.keys(emptyFavs()).sort(), [...KINDS].sort());
  assert.equal(sectionLabel("messages"), "Daily messages");
  assert.equal(sectionLabel("verses"), "Daily verses");
  assert.equal(sectionLabel("sermons"), "Sermons");
  assert.equal(sectionLabel("hymns"), "Hymns");
});

test("malformed stored entries are dropped, well-formed ones kept", async () => {
  const prefs = memoryPrefs({
    [FAV_KEY]: JSON.stringify({ sermons: [null, { noId: true }, SERMON, "junk"] }),
  });
  const favs = await readFavs(prefs);
  assert.deepEqual(favs.sermons, [SERMON]);
});

test("a bad stored value reads as empty, and a partial one is completed", async () => {
  assert.deepEqual(await readFavs(memoryPrefs({ [FAV_KEY]: "{oops" })), emptyFavs());
  const partial = memoryPrefs({ [FAV_KEY]: JSON.stringify({ messages: [MESSAGE] }) });
  const favs = await readFavs(partial);
  assert.equal(favs.messages.length, 1);
  assert.deepEqual(favs.sermons, []);
});

test("toggle adds with snapshot and branchSlug, removes, and isFaved follows", async () => {
  const prefs = memoryPrefs();
  let favs = await readFavs(prefs);
  assert.equal(isFaved(favs, "messages", 5), false);
  let result = await toggleFav(prefs, "messages", MESSAGE);
  assert.equal(result.on, true);
  assert.equal(isFaved(result.favs, "messages", 5), true);
  assert.equal(result.favs.messages[0].snapshot.message, "Full text");
  assert.equal(result.favs.messages[0].branchSlug, "chawama");
  favs = await readFavs(prefs);
  assert.equal(isFaved(favs, "messages", 5), true);
  result = await toggleFav(prefs, "messages", MESSAGE);
  assert.equal(result.on, false);
  assert.equal(isFaved(result.favs, "messages", 5), false);
  // kinds are independent, ids compared as strings
  await toggleFav(prefs, "sermons", SERMON);
  favs = await readFavs(prefs);
  assert.equal(isFaved(favs, "sermons", 7), true);
  assert.equal(isFaved(favs, "sermons", "7"), true);
  assert.equal(isFaved(favs, "hymns", 7), false);
});

test("favourite item builders keep branchSlug, snapshot and a readable subtitle", () => {
  assert.equal(dateLabel("2026-11-22"), "22 November 2026");
  assert.equal(dateLabel("2026-11-16T10:00:00Z"), "16 November 2026");
  assert.equal(dateLabel(""), "");
  assert.equal(dateLabel(null), "");
  assert.deepEqual(
    messageFavItem({ id: 5, title: "Word", date: "2026-11-18", reference_verse: "John 3:16", message: "m" }, "chawama"),
    {
      id: 5,
      title: "Word",
      sub: "18 November 2026 · John 3:16",
      branchSlug: "chawama",
      snapshot: { id: 5, title: "Word", date: "2026-11-18", reference_verse: "John 3:16", message: "m" },
    },
  );
  assert.deepEqual(
    sermonFavItem({ id: 12, video_id: "v", title: "S", preached_at: "2026-11-16T10:00:00Z", reference_verse: "Ps 23" }, "chawama"),
    {
      id: 12,
      title: "S",
      sub: "16 November 2026 · Ps 23",
      branchSlug: "chawama",
      snapshot: { id: 12, video_id: "v", title: "S", preached_at: "2026-11-16T10:00:00Z", reference_verse: "Ps 23" },
    },
  );
  assert.deepEqual(
    hymnFavItem({ id: 9, number: 12, title: "T", collection: "tumbuka" }, "Tumbuka Hymns"),
    {
      id: 9,
      title: "12. T",
      sub: "Tumbuka Hymns",
      branchSlug: "",
      snapshot: { id: 9, number: 12, title: "T", collection: "tumbuka" },
    },
  );
});

// T06 tests
test("1. readFavs drops legacy sermon and verse favourites and keeps valid ones", async () => {
  const prefs = memoryPrefs({
    [FAV_KEY]: JSON.stringify({
      sermons: [
        { id: "abc123", title: "Legacy video_id", sub: "", branchSlug: "chawama", snapshot: null },
        { id: 0, title: "Zero id", sub: "", branchSlug: "chawama", snapshot: null },
        { id: -3, title: "Negative id", sub: "", branchSlug: "chawama", snapshot: null },
        { id: 7, title: "Valid sermon", sub: "", branchSlug: "chawama", snapshot: null },
      ],
      verses: [
        { id: "2026-11-22", title: "Legacy verse", sub: "", snapshot: null },
        { id: "chawama:2026-11-22", title: "Psalm 23:1", sub: "22 November 2026", branchSlug: "chawama", snapshot: null },
      ],
    }),
  });
  const favs = await readFavs(prefs);
  assert.deepEqual(favs.sermons.map((f) => f.id), [7]);
  assert.deepEqual(favs.verses.map((f) => f.id), ["chawama:2026-11-22"]);
});

test("2. two sermons with empty video_id but ids 1 and 2 are separate favourites", async () => {
  const prefs = memoryPrefs();
  const s1 = sermonFavItem({ id: 1, video_id: "", title: "Morning service", preached_at: "2026-11-22T08:00:00Z" }, "chawama");
  const s2 = sermonFavItem({ id: 2, video_id: "", title: "Evening service", preached_at: "2026-11-22T17:00:00Z" }, "chawama");
  await toggleFav(prefs, "sermons", s1);
  const afterBoth = await toggleFav(prefs, "sermons", s2);
  assert.equal(afterBoth.on, true);
  assert.deepEqual(afterBoth.favs.sermons.map((f) => f.id), [1, 2]);
  assert.equal(isFaved(afterBoth.favs, "sermons", 1), true);
  assert.equal(isFaved(afterBoth.favs, "sermons", 2), true);
  const afterRemove = await toggleFav(prefs, "sermons", s1);
  assert.equal(afterRemove.on, false);
  assert.deepEqual(afterRemove.favs.sermons.map((f) => f.id), [2]);
});

test("3. verseFavItem uses ref as title and branchSlug:date as id", () => {
  const item = verseFavItem(
    { text: "The Lord is my shepherd.", ref: "Psalm 23:1", date: "2026-11-22" },
    "chawama",
  );
  assert.equal(item.title, "Psalm 23:1");
  assert.equal(item.id, "chawama:2026-11-22");
  assert.equal(item.sub, "22 November 2026");
  assert.equal(item.branchSlug, "chawama");
  assert.equal(verseFavItem({ text: "Peace.", ref: "", date: "2026-11-22" }, "chawama").title, "Daily verse");
});

test("4. checkQuery includes only the current branch's ids, returns null when none, and caps at 200", () => {
  assert.equal(checkQuery(emptyFavs(), "chawama"), null);
  assert.equal(checkQuery({
    ...emptyFavs(),
    sermons: [{ id: 1, branchSlug: "kanyama" }],
    messages: [{ id: 2, branchSlug: "kanyama" }],
  }, "chawama"), null);
  assert.equal(checkQuery({
    ...emptyFavs(),
    sermons: [{ id: 1, branchSlug: "chawama" }],
  }, ""), null);

  const path = checkQuery({
    ...emptyFavs(),
    sermons: [
      { id: 1, branchSlug: "chawama" },
      { id: 9, branchSlug: "kanyama" },
      { id: 2, branchSlug: "chawama" },
    ],
    messages: [
      { id: 3, branchSlug: "chawama" },
      { id: 4, branchSlug: "kanyama" },
    ],
  }, "chawama");
  assert.equal(path, "/app/favourites/check/?branch=chawama&sermons=1,2&messages=3");

  const manySermons = Array.from({ length: 250 }, (_, i) => ({ id: i + 1, branchSlug: "chawama" }));
  const manyMessages = Array.from({ length: 220 }, (_, i) => ({ id: i + 1000, branchSlug: "chawama" }));
  const capped = checkQuery({ ...emptyFavs(), sermons: manySermons, messages: manyMessages }, "chawama");
  const params = new URLSearchParams(capped.split("?")[1]);
  assert.equal(params.get("sermons").split(",").length, 200);
  assert.equal(params.get("messages").split(",").length, 200);
  assert.equal(params.get("sermons").split(",")[0], "1");
  assert.equal(params.get("sermons").split(",")[199], "200");
});

test("5. applyStale flags only current branch's missing ids, leaves other branches untouched, and reads storage fresh", async () => {
  const prefs = memoryPrefs();
  const sA = sermonFavItem({ id: 1, title: "Sermon A", preached_at: "2026-11-22" }, "chawama");
  const sB = sermonFavItem({ id: 2, title: "Sermon B", preached_at: "2026-11-22" }, "chawama");
  const sOther = sermonFavItem({ id: 3, title: "Other branch sermon", preached_at: "2026-11-22" }, "kanyama");
  const mAlive = messageFavItem({ id: 10, title: "Live msg", date: "2026-11-22" }, "chawama");
  const mGone = messageFavItem({ id: 11, title: "Gone msg", date: "2026-11-21" }, "chawama");
  const mOther = messageFavItem({ id: 12, title: "Other branch msg", date: "2026-11-22" }, "kanyama");

  await toggleFav(prefs, "sermons", sA);
  await toggleFav(prefs, "sermons", sB);
  await toggleFav(prefs, "sermons", sOther);
  await toggleFav(prefs, "messages", mAlive);
  await toggleFav(prefs, "messages", mGone);
  await toggleFav(prefs, "messages", mOther);

  // Remove B in storage before applyStale runs; an answer listing both A and B must not bring B back.
  await toggleFav(prefs, "sermons", sB);

  const updated = await applyStale(prefs, "chawama", { sermons: [1, 2], messages: [10] });
  assert.deepEqual(updated.sermons.map((f) => f.id), [1, 3]);
  assert.equal(updated.sermons.find((f) => f.id === 1).stale, false);
  assert.equal(updated.sermons.find((f) => f.id === 3).stale, false);
  assert.equal(updated.messages.find((f) => f.id === 10).stale, false);
  assert.equal(updated.messages.find((f) => f.id === 11).stale, true);
  assert.equal(updated.messages.find((f) => f.id === 12).stale, false);

  // Also verify persisted storage matches and a missing current-branch sermon gets flagged while other branch stays false.
  const updated2 = await applyStale(prefs, "chawama", { sermons: [], messages: [10, 11] });
  assert.equal(updated2.sermons.find((f) => f.id === 1).stale, true);
  assert.equal(updated2.sermons.find((f) => f.id === 3).stale, false);
  assert.equal(updated2.messages.find((f) => f.id === 11).stale, false);
  const persisted = await readFavs(prefs);
  assert.deepEqual(persisted.sermons.map((f) => f.id), [1, 3]);
  assert.equal(persisted.sermons.find((f) => f.id === 1).stale, true);
  assert.equal(persisted.sermons.find((f) => f.id === 3).stale, false);
});

