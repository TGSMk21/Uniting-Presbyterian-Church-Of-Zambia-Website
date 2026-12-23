// Tests for offline phrase, reference, KJV-to-GNT bridge, and semantic Bible search
// verified directly against the real 66-book bundled Good News Bible.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  flattenBibleBook,
  parseReference,
  searchBibleAsync,
  searchIndex,
  stemWord,
} from "../src/lib/bibleSearch.js";

const GNT_META = JSON.parse(readFileSync(new URL("../src/data/bible/gnt/meta.json", import.meta.url), "utf8"));
const BOOKS = GNT_META.books;

function loadBundledEntries() {
  const entries = [];
  for (const book of BOOKS) {
    const data = JSON.parse(readFileSync(new URL(`../src/data/bible/gnt/${book.id}.json`, import.meta.url), "utf8"));
    entries.push(...flattenBibleBook(book, data));
  }
  return entries;
}

const ALL_VERSES = loadBundledEntries();

test("parseReference resolves full names, abbreviations, numbered books and chapter-only queries", () => {
  assert.deepEqual(parseReference("John 3:16", BOOKS), { book: "JHN", bookName: "John", chapter: 3, verse: "16" });
  assert.deepEqual(parseReference("Ps 23", BOOKS), { book: "PSA", bookName: "Psalms", chapter: 23, verse: null });
  assert.deepEqual(parseReference("1 Cor 13:4", BOOKS), { book: "1CO", bookName: "1 Corinthians", chapter: 13, verse: "4" });
  assert.deepEqual(parseReference("phil 4:6-7", BOOKS), { book: "PHP", bookName: "Philippians", chapter: 4, verse: "6" });
  assert.equal(parseReference("John 99:1", BOOKS), null);
  assert.equal(parseReference("feeling anxious", BOOKS), null);
});

test("stemWord normalizes common English verb and noun endings", () => {
  assert.equal(stemWord("forgiving"), "forgiv");
  assert.equal(stemWord("shepherds"), "shepherd");
  assert.equal(stemWord("worries"), "worry");
  assert.equal(stemWord("healed"), "heal");
});

test("direct reference search ranks the exact passage first", () => {
  const hits = searchIndex(ALL_VERSES, "John 3:16", { books: BOOKS, limit: 10 });
  assert.ok(hits.length > 0);
  assert.equal(hits[0].book, "JHN");
  assert.equal(hits[0].chapter, 3);
  assert.equal(hits[0].verse, "16");
  assert.equal(hits[0].kind, "reference");
});

test("exact phrase search finds verbatim phrases in the Good News Bible", () => {
  const shepherd = searchIndex(ALL_VERSES, "The Lord is my shepherd", { books: BOOKS, limit: 10 });
  assert.ok(shepherd.length > 0);
  assert.equal(shepherd[0].book, "PSA");
  assert.equal(shepherd[0].chapter, 23);
  assert.equal(shepherd[0].verse, "1");
  assert.equal(shepherd[0].kind, "exact");

  const word = searchIndex(ALL_VERSES, "In the beginning the Word already existed", { books: BOOKS, limit: 5 });
  assert.equal(word[0].book, "JHN");
  assert.equal(word[0].chapter, 1);
  assert.equal(word[0].verse, "1");
  assert.equal(word[0].kind, "exact");
});

test("semantic search finds relevant passages for natural life queries and KJV phrases", () => {
  const anxious = searchIndex(ALL_VERSES, "feeling anxious and worried", { books: BOOKS, limit: 15 });
  const anxiousRefs = anxious.map((h) => `${h.book}:${h.chapter}:${h.verse}`);
  assert.ok(
    anxiousRefs.includes("PHP:4:6") || anxiousRefs.includes("MAT:6:25") || anxiousRefs.includes("1PE:5:7"),
    `Expected anxiety passages in top results, got ${anxiousRefs.slice(0, 8)}`,
  );

  const forgive = searchIndex(ALL_VERSES, "forgiving someone who hurt me", { books: BOOKS, limit: 15 });
  const forgiveRefs = forgive.map((h) => `${h.book}:${h.chapter}:${h.verse}`);
  assert.ok(
    forgiveRefs.includes("EPH:4:32") || forgiveRefs.includes("COL:3:13") || forgiveRefs.includes("MAT:6:14"),
    `Expected forgiveness passages in top results, got ${forgiveRefs.slice(0, 8)}`,
  );

  const strength = searchIndex(ALL_VERSES, "strength when weak or tired", { books: BOOKS, limit: 15 });
  const strengthRefs = strength.map((h) => `${h.book}:${h.chapter}:${h.verse}`);
  assert.ok(
    strengthRefs.includes("ISA:40:29") || strengthRefs.includes("ISA:40:31") || strengthRefs.includes("PHP:4:13"),
    `Expected strength passages in top results, got ${strengthRefs.slice(0, 8)}`,
  );

  // KJV phrasing bridge: "valley of the shadow of death" finds Psalm 23:4 in GNT.
  const kjv = searchIndex(ALL_VERSES, "valley of the shadow of death", { books: BOOKS, limit: 10 });
  assert.ok(
    kjv.some((h) => h.book === "PSA" && h.chapter === 23 && h.verse === "4"),
    `Expected Psalm 23:4 for KJV shadow of death phrase, got ${kjv.map((h) => `${h.book}:${h.chapter}:${h.verse}`)}`,
  );
});

test("searchBibleAsync indexes in chunks and honours cancellation", async () => {
  const fakeBible = {
    code: "gnt-test",
    books: BOOKS.slice(0, 20),
    load: Object.fromEntries(
      BOOKS.slice(0, 20).map((b) => [
        b.id,
        () => JSON.parse(readFileSync(new URL(`../src/data/bible/gnt/${b.id}.json`, import.meta.url), "utf8")),
      ]),
    ),
  };
  const hits = await searchBibleAsync({ bible: fakeBible, query: "The Lord is my shepherd", chunkSize: 5 });
  assert.ok(hits && hits[0].book === "PSA" && hits[0].chapter === 23);

  const cancelled = await searchBibleAsync({
    bible: { ...fakeBible, code: "gnt-cancel" },
    query: "shepherd",
    chunkSize: 2,
    isCancelled: () => true,
  });
  assert.equal(cancelled, null);
});
