import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectionCount, filterHymns, findHymn, mergeHymns, sortHymns } from "../src/lib/hymns.js";
import { hymnCollectionsResource, hymnsResource } from "../src/lib/resources.js";
import { BUNDLED_HYMN_COUNTS } from "../src/data/hymns/index.js";

const COLLECTIONS = {
  collections: [
    { collection: "tumbuka", label: "Tumbuka Hymns", count: 2 },
    { collection: "chewa", label: "Chewa Hymns", count: 0 },
    { collection: "english", label: "English Hymns", count: 1 },
  ],
};
const ENGLISH = {
  collection: "english",
  hymns: [
    { id: 2, collection: "english", number: 2, title: "Rock of Ages", verses: ["v1"], chorus: "c", notes: "" },
    { id: 1, collection: "english", number: 1, title: "Amazing Grace", verses: ["a", "b"], chorus: "", notes: "1779" },
  ],
};

test("hymnCollectionsResource: key, path and validate (bad payload refused)", () => {
  const r = hymnCollectionsResource();
  assert.equal(r.key, "hymn-collections");
  assert.equal(r.path, "/app/hymns/collections/");
  assert.equal(r.maxAgeMs, 24 * 60 * 60_000);
  assert.equal(r.validate(COLLECTIONS), true);
  assert.equal(r.validate({ nope: 1 }), false);
  assert.equal(r.validate(null), false);
});

test("hymnsResource: key, path and validate (wrong collection refused)", () => {
  const r = hymnsResource("english");
  assert.equal(r.key, "hymns.english");
  assert.equal(r.path, "/app/hymns/?collection=english");
  assert.equal(r.validate(ENGLISH), true);
  assert.equal(r.validate({ ...ENGLISH, collection: "tumbuka" }), false);
  assert.equal(r.validate({ collection: "english" }), false);
});

test("search matches title or number; list sorts by number then title", () => {
  const hymns = ENGLISH.hymns;
  assert.deepEqual(filterHymns(hymns, "grace").map((h) => h.id), [1]);
  assert.deepEqual(filterHymns(hymns, "2").map((h) => h.id), [2]);
  assert.equal(filterHymns(hymns, "").length, 2);
  assert.deepEqual(filterHymns(hymns, "zzz"), []);
  assert.deepEqual(sortHymns(hymns).map((h) => h.number), [1, 2]);
  assert.deepEqual(sortHymns([{ number: 3, title: "B" }, { number: 3, title: "A" }]).map((h) => h.title), ["A", "B"]);
});

test("searching a number puts the exact number match first", () => {
  const hymns = [
    { id: 21, number: 21, title: "Twenty-one" },
    { id: 10, number: 10, title: "Ten" },
    { id: 1, number: 1, title: "One" },
    { id: 5, number: 5, title: "Psalm 1" },
  ];
  assert.deepEqual(filterHymns(hymns, "1").map((h) => h.number), [1, 21, 10, 5]);
});

test("mergeHymns keeps bundled hymns offline-first, applies server edits without changing stable ids, and adds new server hymns", () => {
  const bundled = [
    { id: 100001, collection: "english", number: 1, title: "Holy, Holy, Holy", verses: ["Old"], chorus: "", notes: "" },
    { id: 100002, collection: "english", number: 2, title: "Rock of Ages", verses: ["B"], chorus: "", notes: "" },
  ];
  // Offline (remote null or empty) returns bundled immediately.
  assert.deepEqual(mergeHymns(bundled, null).map((h) => h.number), [1, 2]);
  assert.deepEqual(mergeHymns(bundled, []).map((h) => h.number), [1, 2]);

  // Online updates override text by number while preserving bundled id for favourites.
  const remote = [
    { id: 5, collection: "english", number: 1, title: "Holy, Holy, Holy (edited)", verses: ["Updated"], chorus: "", notes: "Nicaea" },
    { id: 9, collection: "english", number: 3, title: "New Hymn", verses: ["Fresh"], chorus: "", notes: "" },
  ];
  const merged = mergeHymns(bundled, remote);
  assert.deepEqual(merged.map((h) => h.number), [1, 2, 3]);
  assert.equal(merged[0].id, 100001);
  assert.equal(merged[0].title, "Holy, Holy, Holy (edited)");
  assert.equal(merged[2].id, 9);

  assert.equal(findHymn(merged, 100001)?.number, 1);
  assert.equal(findHymn(merged, "2")?.id, 100002);
  assert.equal(findHymn(merged, 999), null);
});

test("collectionCount prefers bundled count when offline or server is empty, and uses higher remote count when hymns are added", () => {
  assert.equal(collectionCount(undefined, 384), 384);
  assert.equal(collectionCount(0, 384), 384);
  assert.equal(collectionCount(390, 384), 390);
  assert.equal(collectionCount(5, 0), 5);
  assert.equal(collectionCount(undefined, 0), null);
});

test("bundled offline hymnbooks are complete, valid, and ordered by number", () => {
  const expected = { english: 384, chewa: 384, tumbuka: 462 };
  assert.deepEqual(BUNDLED_HYMN_COUNTS, expected);
  for (const [col, count] of Object.entries(expected)) {
    const rows = JSON.parse(readFileSync(new URL(`../src/data/hymns/${col}.json`, import.meta.url), "utf8"));
    assert.equal(rows.length, count, `${col} count`);
    const seen = new Set();
    for (let i = 0; i < rows.length; i++) {
      const h = rows[i];
      assert.equal(h.collection, col);
      assert.equal(h.number, i + 1);
      assert.ok(h.title.length > 0);
      assert.ok(Array.isArray(h.verses) && h.verses.length > 0);
      assert.ok(!seen.has(h.number));
      seen.add(h.number);
    }
  }
});
