import assert from "node:assert/strict";
import { test } from "node:test";
import { pickBible } from "../src/lib/bible.js";
import {
  REMOTE_BIBLES,
  chapterCacheKey,
  chapterUrl,
  loadBibleChapter,
  mergeBibles,
  parseHelloAoChapter,
} from "../src/lib/bibleApi.js";
import { checkKey, memoryBlobs } from "../src/lib/blobStore.js";

test("remote Bibles cover English (BSB, KJV) and Chichewa with all 66 books and valid cache keys", () => {
  assert.deepEqual(REMOTE_BIBLES.map((b) => b.code), ["bsb", "kjv", "chewa"]);
  for (const b of REMOTE_BIBLES) {
    assert.equal(b.books.length, 66);
    assert.ok(b.apiId);
    assert.ok(b.tabLabel);
    assert.doesNotThrow(() => checkKey(chapterCacheKey(b.code, "JHN", 3)));
    assert.doesNotThrow(() => checkKey(chapterCacheKey(b.code, "1CO", 13)));
  }
  assert.equal(pickBible(REMOTE_BIBLES, {}, "en").code, "bsb");
  assert.equal(pickBible(REMOTE_BIBLES, {}, "chewa").code, "chewa");
  assert.equal(pickBible(REMOTE_BIBLES, {}, "nyanja").code, "chewa");
  assert.equal(pickBible(REMOTE_BIBLES, { code: "kjv" }, "en").code, "kjv");
});

test("mergeBibles lets bundled offline Bibles override matching codes while keeping remote ones", () => {
  const bundled = [{ code: "chewa", name: "Local Chichewa", language: "chewa", books: [], load: {} }];
  const merged = mergeBibles(bundled, REMOTE_BIBLES);
  assert.deepEqual(merged.map((b) => b.code), ["chewa", "bsb", "kjv"]);
  assert.equal(merged[0].name, "Local Chichewa");
});

test("parseHelloAoChapter parses headings, Psalm superscriptions, poetry, wordsOfJesus, and strips noteIds", () => {
  const psalm = {
    chapter: {
      content: [
        { type: "heading", content: ["The LORD Is My Shepherd"] },
        {
          type: "verse",
          number: 1,
          content: [
            { text: "A Psalm of David.", descriptive: true },
            { text: "The LORD is my shepherd;", poem: 1 },
            { noteId: 50 },
            { text: "I shall not want.", poem: 2 },
          ],
        },
        {
          type: "verse",
          number: 2,
          content: [
            { text: "He makes me lie down in green pastures;", poem: 1 },
            { lineBreak: true },
            { text: "He leads me beside quiet waters.", poem: 2 },
          ],
        },
        { type: "line_break" },
        {
          type: "verse",
          number: 3,
          content: ["Jesus answered,", { text: "Peace be with you.", wordsOfJesus: true }],
        },
      ],
    },
  };
  assert.deepEqual(parseHelloAoChapter(psalm), [
    { h: "The LORD Is My Shepherd" },
    { h: "A Psalm of David." },
    { v: "1", t: "The LORD is my shepherd; I shall not want.", p: 1 },
    { v: "2", t: "He makes me lie down in green pastures; He leads me beside quiet waters." },
    { v: "3", t: "Jesus answered, Peace be with you.", p: 1 },
  ]);
  assert.deepEqual(parseHelloAoChapter(null), []);
  assert.deepEqual(parseHelloAoChapter({ chapter: { content: [] } }), []);
});

test("loadBibleChapter caches fetched chapters on-device and serves them offline on revisit", async () => {
  const blobs = memoryBlobs();
  const memory = new Map();
  let calls = 0;
  const bsb = REMOTE_BIBLES[0];
  const samplePayload = {
    chapter: {
      content: [
        { type: "heading", content: ["Jesus Teaches Nicodemus"] },
        { type: "verse", number: 16, content: ["For God so loved the world."] },
      ],
    },
  };
  const okFetcher = async (url) => {
    calls += 1;
    assert.equal(url, chapterUrl("BSB", "JHN", 3));
    return { ok: true, json: async () => samplePayload };
  };

  // First load fetches from HelloAO and caches in both memory and blobs.
  const first = await loadBibleChapter({ bible: bsb, book: "JHN", chapter: 3, blobs, memory, fetcher: okFetcher });
  assert.equal(first.source, "network");
  assert.equal(first.items.length, 2);
  assert.equal(calls, 1);

  // Second load with memory intact hits memory without fetching.
  const second = await loadBibleChapter({ bible: bsb, book: "JHN", chapter: 3, blobs, memory, fetcher: okFetcher });
  assert.equal(second.source, "cache");
  assert.equal(calls, 1);

  // After app restart (empty memory) while offline, blobs serves the saved chapter!
  const offlineFetcher = async () => { throw new Error("offline"); };
  const third = await loadBibleChapter({ bible: bsb, book: "JHN", chapter: 3, blobs, memory: new Map(), fetcher: offlineFetcher });
  assert.equal(third.source, "cache");
  assert.equal(third.items[1].t, "For God so loved the world.");

  // Uncached chapter while offline returns offline error cleanly.
  const missing = await loadBibleChapter({ bible: bsb, book: "ROM", chapter: 8, blobs, memory: new Map(), fetcher: offlineFetcher });
  assert.equal(missing.items, null);
  assert.equal(missing.error, "offline");
});

test("loadBibleChapter prefers bundled offline books without calling the network", async () => {
  const localBible = {
    code: "en",
    books: [{ id: "JHN", name: "John", chapters: 1 }],
    load: { JHN: () => ({ chapters: [[{ v: "1", t: "In the beginning.", p: 1 }]] }) },
  };
  let called = false;
  const res = await loadBibleChapter({
    bible: localBible,
    book: "JHN",
    chapter: 1,
    fetcher: async () => { called = true; throw new Error("should not fetch"); },
  });
  assert.equal(res.source, "bundled");
  assert.equal(res.items[0].t, "In the beginning.");
  assert.equal(called, false);
});

test("bundled Good News Bible (GNT) has all 66 books, 1,189 chapters, and merges first ahead of API Bibles", async () => {
  const { readFileSync } = await import("node:fs");
  const dir = new URL("../src/data/bible/gnt/", import.meta.url);
  const meta = JSON.parse(readFileSync(new URL("meta.json", dir), "utf8"));
  assert.equal(meta.code, "gnt");
  assert.equal(meta.short, "GNT");
  assert.equal(meta.books.length, 66);
  let totalChapters = 0;
  for (const b of meta.books) {
    const data = JSON.parse(readFileSync(new URL(`${b.id}.json`, dir), "utf8"));
    assert.equal(data.chapters.length, b.chapters, `${b.id} chapter count mismatch`);
    for (let i = 0; i < data.chapters.length; i += 1) {
      assert.ok(data.chapters[i].length > 0, `${b.id} ch ${i + 1} should not be empty`);
      totalChapters += 1;
    }
  }
  assert.equal(totalChapters, 1189);
  const merged = mergeBibles([meta], REMOTE_BIBLES);
  assert.deepEqual(merged.map((b) => b.code), ["gnt", "bsb", "kjv", "chewa"]);
  assert.equal(pickBible(merged, {}, "en").code, "gnt");
  assert.equal(pickBible(merged, {}, "chewa").code, "chewa");
});

