// T39: the Bible's logic, reading the church's files, and the new-events badge.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  BOOKS, bookId, booksFromSheet, cleanUsfm, findBooks, parseSheet, parseUsfm, pickBible, placeIn, shareWords, stepChapter, verseRef,
} from "../src/lib/bible.js";
import { badgeText, newEvents } from "../src/lib/events.js";
import { markManyRead, readMarks, SEEN_EVENTS } from "../src/lib/marks.js";
import { memoryPrefs } from "../src/lib/storage.js";
import { keysToRemove } from "../src/lib/wipe.js";
import { addBible, indexModule, listBibles, removeBible } from "../scripts/bible.mjs";

const bible = (code, language, books) => ({ code, name: code, short: code.toUpperCase(), language, books });
const EN = bible("en", "en", [
  { id: "GEN", name: "Genesis", chapters: 50 },
  { id: "OBA", name: "Obadiah", chapters: 1 },
  { id: "JHN", name: "John", chapters: 21 },
  { id: "REV", name: "Revelation", chapters: 22 },
]);

test("the 66 books, in order, 39 old and 27 new", () => {
  assert.equal(BOOKS.length, 66);
  assert.equal(new Set(BOOKS.map((b) => b.id)).size, 66);
  assert.equal(BOOKS.filter((b) => b.testament === "old").length, 39);
  assert.deepEqual([BOOKS[0].id, BOOKS[38].id, BOOKS[39].id, BOOKS[65].id], ["GEN", "MAL", "MAT", "REV"]);
});

test("book codes from codes and English names", () => {
  assert.equal(bookId("jhn"), "JHN");
  assert.equal(bookId("John"), "JHN");
  assert.equal(bookId("1 Kings"), "1KI");
  assert.equal(bookId("II Kings"), "2KI");
  assert.equal(bookId("Psalm"), "PSA");
  assert.equal(bookId("Song of Solomon"), "SNG");
  assert.equal(bookId("Mateyu"), null);
});

test("which Bible opens: the saved one, else the member's language, else English", () => {
  const ny = bible("chewa", "chewa", EN.books);
  const tu = bible("tumbuka", "tumbuka", EN.books);
  const all = [EN, ny, tu];
  assert.equal(pickBible([], {}, "en"), null);
  assert.equal(pickBible(all, { code: "tumbuka" }, "chewa").code, "tumbuka");
  assert.equal(pickBible(all, { code: "gone" }, "chewa").code, "chewa");
  assert.equal(pickBible(all, {}, "nyanja").code, "chewa", "Nyanja readers get the Chewa Bible");
  assert.equal(pickBible(all, {}, "tumbuka").code, "tumbuka");
  assert.equal(pickBible(all, {}, "bemba").code, "en");
  assert.equal(pickBible([tu], {}, "bemba").code, "tumbuka");
});

test("the reading place is always in the Bible", () => {
  assert.deepEqual(placeIn(EN, { book: "REV", chapter: 3 }), { book: "REV", chapter: 3 });
  assert.deepEqual(placeIn(EN, { book: "REV", chapter: 99 }), { book: "REV", chapter: 22 });
  assert.deepEqual(placeIn(EN, { book: "ACT", chapter: 2 }), { book: "JHN", chapter: 2 }, "a missing book opens John");
  assert.deepEqual(placeIn(EN, null), { book: "JHN", chapter: 1 });
  assert.deepEqual(placeIn(bible("x", "en", [{ id: "PSA", name: "Psalms", chapters: 150 }]), {}), { book: "PSA", chapter: 1 });
  assert.equal(placeIn(bible("x", "en", []), {}), null);
});

test("next and previous chapters cross books and stop at the ends", () => {
  assert.deepEqual(stepChapter(EN, { book: "JHN", chapter: 3 }, 1), { book: "JHN", chapter: 4 });
  assert.deepEqual(stepChapter(EN, { book: "GEN", chapter: 50 }, 1), { book: "OBA", chapter: 1 });
  assert.deepEqual(stepChapter(EN, { book: "JHN", chapter: 1 }, -1), { book: "OBA", chapter: 1 });
  assert.deepEqual(stepChapter(EN, { book: "REV", chapter: 1 }, -1), { book: "JHN", chapter: 21 });
  assert.equal(stepChapter(EN, { book: "GEN", chapter: 1 }, -1), null);
  assert.equal(stepChapter(EN, { book: "REV", chapter: 22 }, 1), null);
});

test("finding a book by its own name, its English name or a part of either", () => {
  const books = [{ id: "1JN", name: "1 Yohane", chapters: 5 }, { id: "JHN", name: "Yohane", chapters: 21 }, { id: "MAT", name: "Mateyu", chapters: 28 }];
  assert.deepEqual(findBooks(books, "").map((b) => b.id), ["1JN", "JHN", "MAT"]);
  assert.deepEqual(findBooks(books, "yoh").map((b) => b.id), ["1JN", "JHN"]);
  assert.deepEqual(findBooks(books, "matth").map((b) => b.id), ["MAT"], "English names work too");
  assert.deepEqual(findBooks(books, "TEY").map((b) => b.id), ["MAT"]);
  assert.deepEqual(findBooks(books, "Zzz"), []);
});

test("verse references and the words to share", () => {
  assert.equal(verseRef("John", 3, ["16"]), "John 3:16");
  assert.equal(verseRef("John", 3, ["18", "16", "17"]), "John 3:16-18");
  assert.equal(verseRef("John", 3, ["16", "18", "19"]), "John 3:16, 18-19");
  assert.equal(verseRef("Yohane", 3, ["4-5", "6"]), "Yohane 3:4-6");
  assert.equal(verseRef("John", 3, []), "John 3");
  const items = [{ h: "Heading" }, { v: "16", t: "For God so loved." }, { v: "17", t: "For God sent." }];
  const words = shareWords(EN, "John", 3, items, ["17", "16"]);
  assert.equal(words.ref, "John 3:16-17");
  assert.equal(words.text, "For God so loved. For God sent.\n\nJohn 3:16-17 (EN)");
});

const USFM = String.raw`\id JHN Test text
\h John
\toc1 The Gospel of John
\toc2 John
\mt1 John
\c 1
\s1 The Word
\p
\v 1 In the beginning was the Word,\f + \fr 1:1 \ft A note.\f* and the Word was with God.
\v 2 The same was \add in\add* the beginning.
\q1
\v 3 All things \w were|strong="G1096"\w* made
\q2 by him.
\c 2
\p
\v 1 On the third day \x - \xo 2:1 \xt Matt 1.\x*there was a wedding.
\v 2-3 Two verses \wj said Jesus\wj* together.
`;

test("reading a USFM book: names, chapters, headings, paragraphs, notes removed", () => {
  const book = parseUsfm(USFM);
  assert.equal(book.id, "JHN");
  assert.equal(book.name, "John");
  assert.equal(book.chapters.length, 2);
  assert.deepEqual(book.chapters[0], [
    { h: "The Word" },
    { v: "1", t: "In the beginning was the Word, and the Word was with God.", p: 1 },
    { v: "2", t: "The same was in the beginning." },
    { v: "3", t: "All things were made by him.", p: 1 },
  ]);
  assert.deepEqual(book.chapters[1], [
    { v: "1", t: "On the third day there was a wedding.", p: 1 },
    { v: "2-3", t: "Two verses said Jesus together." },
  ]);
  assert.equal(cleanUsfm(String.raw`a \nd Lord\nd* b`), "a Lord b");
});

test("reading a sheet: quotes, tabs, names, headings and unknown books", () => {
  const csv = 'Book,Chapter,Verse,Text,Book_name,Heading\nJHN,3,16,"Pakuti Mulungu, anakonda ""dziko""",Yohane,Chikondi\nJohn,3,17,Pakuti,,\nGenesis,1,1,Pachiyambi,Genesis,\nNowhere,1,1,x,,\n';
  const rows = parseSheet(csv);
  assert.equal(rows[1][3], 'Pakuti Mulungu, anakonda "dziko"');
  const { books, unknown } = booksFromSheet(rows);
  assert.deepEqual(books.map((b) => [b.id, b.name, b.chapters.length]), [["GEN", "Genesis", 1], ["JHN", "Yohane", 3]]);
  assert.deepEqual(books[1].chapters[0], [], "chapters before the first one given are empty, not missing");
  assert.deepEqual(books[1].chapters[2], [{ h: "Chikondi" }, { v: "16", t: 'Pakuti Mulungu, anakonda "dziko"', p: 1 }, { v: "17", t: "Pakuti" }]);
  assert.deepEqual(unknown, ["Nowhere"]);
  assert.equal(parseSheet("book\tchapter\tverse\ttext\nREV\t22\t21\tAmen\n")[1][3], "Amen");
  assert.throws(() => booksFromSheet(parseSheet("a,b\n1,2\n")), /columns named book, chapter, verse and text/);
});

test("the script adds, lists and removes a Bible, and the index loads each book lazily", () => {
  const dir = mkdtempSync(join(tmpdir(), "bible-"));
  const src = join(dir, "src");
  const data = join(dir, "data");
  mkdirSync(src);
  writeFileSync(join(src, "44JHN.usfm"), USFM);
  writeFileSync(join(src, "01GEN.sfm"), String.raw`\id GEN` + "\n" + String.raw`\h Genesis` + "\n" + String.raw`\c 1` + "\n" + String.raw`\p` + "\n" + String.raw`\v 1 In the beginning.`);
  writeFileSync(join(src, "notes.txt"), "no id here");
  const { meta, problems } = addBible({ source: src, code: "en-test", name: "Test Bible", short: "TB", language: "en" }, data);
  assert.deepEqual(meta.books, [{ id: "GEN", name: "Genesis", chapters: 1 }, { id: "JHN", name: "John", chapters: 2 }]);
  assert.match(problems.join(" "), /notes\.txt: no \\id line/);
  assert.deepEqual(readdirSync(join(data, "en-test")).sort(), ["GEN.json", "JHN.json", "meta.json"]);
  assert.deepEqual(JSON.parse(readFileSync(join(data, "en-test", "GEN.json"), "utf8")), { chapters: [[{ v: "1", t: "In the beginning.", p: 1 }]] });
  const index = readFileSync(join(data, "index.js"), "utf8");
  assert.match(index, /"JHN": \(\) => require\("\.\/en-test\/JHN\.json"\)/);
  assert.match(index, /language: "en"/);
  assert.equal(listBibles(data).length, 1);
  assert.throws(() => addBible({ source: src, code: "Bad Code", name: "x", language: "en" }, data), /--code/);
  assert.throws(() => addBible({ source: src, code: "xx", name: "x", language: "french" }, data), /--language/);
  removeBible("en-test", data);
  assert.equal(existsSync(join(data, "en-test")), false);
  assert.match(readFileSync(join(data, "index.js"), "utf8"), /export const BIBLES = \[\];/);
});

test("the index in the app is the one the script would write", () => {
  const here = join(import.meta.dirname, "..", "src", "data", "bible");
  assert.equal(readFileSync(join(here, "index.js"), "utf8"), indexModule(listBibles(here)));
});

test("new events: from today on, not yet seen", () => {
  const events = [{ id: 1, date: "2026-12-18" }, { id: 2, date: "2026-12-19" }, { id: 3, date: "2027-01-03" }];
  assert.deepEqual(newEvents(events, [], "2026-12-19").map((e) => e.id), [2, 3]);
  assert.deepEqual(newEvents(events, ["2"], "2026-12-19").map((e) => e.id), [3]);
  assert.deepEqual(newEvents(events, ["2", "3"], "2026-12-19"), []);
  assert.deepEqual(newEvents(undefined, undefined, "2026-12-19"), []);
  assert.equal(badgeText(0), "");
  assert.equal(badgeText(3), "3");
  assert.equal(badgeText(12), "9+");
});

test("seen events are saved once each, kept to a limit, and go with Delete my information", async () => {
  const prefs = memoryPrefs();
  assert.deepEqual(await markManyRead(prefs, SEEN_EVENTS, [1, 2]), ["1", "2"]);
  assert.deepEqual(await markManyRead(prefs, SEEN_EVENTS, [2, 3]), ["1", "2", "3"]);
  assert.deepEqual(await readMarks(prefs, SEEN_EVENTS), ["1", "2", "3"]);
  const many = await markManyRead(prefs, SEEN_EVENTS, Array.from({ length: 500 }, (_, i) => i + 10));
  assert.equal(many.length, 400);
  assert.equal(many.at(-1), "509");
  assert.deepEqual(keysToRemove([SEEN_EVENTS, "upcz.bible", "upcz.language"]), [SEEN_EVENTS, "upcz.bible"]);
});
