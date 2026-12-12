import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatImportOutcome,
  hymnMeta,
  hymnOneLine,
  parseHymnBatch,
  parseVerses,
  previewHymnBatch,
  versesToText,
} from "../Utilities/hymnText.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("a 2-verse text with 4 lines each gives 2 verses keeping inner line breaks", () => {
  const input = [
    "Amazing grace how sweet the sound",
    "That saved a wretch like me",
    "I once was lost but now am found",
    "Was blind but now I see",
    "",
    "Twas grace that taught my heart to fear",
    "And grace my fears relieved",
    "How precious did that grace appear",
    "The hour I first believed",
  ].join("\n");

  const verses = parseVerses(input);
  assert.equal(verses.length, 2);
  assert.equal(verses[0].split("\n").length, 4);
  assert.equal(verses[1].split("\n").length, 4);
  assert.equal(
    verses[0],
    "Amazing grace how sweet the sound\nThat saved a wretch like me\nI once was lost but now am found\nWas blind but now I see",
  );
});

test("CRLF input works", () => {
  const input = "Line one\r\nLine two\r\n\r\nVerse two line one\r\nVerse two line two";
  assert.deepEqual(parseVerses(input), [
    "Line one\nLine two",
    "Verse two line one\nVerse two line two",
  ]);
});

test("extra blank lines and trailing spaces are dropped", () => {
  const input = "\n\nLine one   \nLine two\t \n  \n\n\nLine three  \nLine four \n\n  ";
  assert.deepEqual(parseVerses(input), [
    "Line one\nLine two",
    "Line three\nLine four",
  ]);
});

test("versesToText(parseVerses(x)) round-trips cleanly", () => {
  const clean = "Line one\nLine two\nLine three\n\nSecond verse one\nSecond verse two";
  assert.equal(versesToText(parseVerses(clean)), clean);
  assert.equal(versesToText([]), "");
  assert.equal(versesToText(null), "");
});

test("parseHymnBatch parses normal multi-hymn paste with verses", () => {
  const input = [
    "1 Amazing grace",
    "Amazing grace, how sweet the sound",
    "That saved a wretch like me",
    "",
    "Through many dangers, toils and snares",
    "I have already come",
    "",
    "2 Rock of ages",
    "Rock of ages, cleft for me",
    "Let me hide myself in thee",
  ].join("\n");

  const { hymns, errors } = parseHymnBatch(input, "english");
  assert.deepEqual(errors, []);
  assert.deepEqual(hymns, [
    {
      collection: "english",
      number: 1,
      title: "Amazing grace",
      verses: [
        "Amazing grace, how sweet the sound\nThat saved a wretch like me",
        "Through many dangers, toils and snares\nI have already come",
      ],
      chorus: "",
      notes: "",
    },
    {
      collection: "english",
      number: 2,
      title: "Rock of ages",
      verses: ["Rock of ages, cleft for me\nLet me hide myself in thee"],
      chorus: "",
      notes: "",
    },
  ]);
});

test("parseHymnBatch extracts Chorus: blocks separately from verses", () => {
  const input = [
    "12 Blessed assurance",
    "Blessed assurance, Jesus is mine",
    "Oh, what a foretaste of glory divine",
    "",
    "Chorus: This is my story, this is my song",
    "Praising my Saviour all the day long",
    "",
    "Perfect submission, all is at rest",
  ].join("\n");

  const { hymns, errors } = parseHymnBatch(input, "english");
  assert.deepEqual(errors, []);
  assert.equal(hymns.length, 1);
  assert.equal(hymns[0].verses.length, 2);
  assert.equal(hymns[0].chorus, "This is my story, this is my song\nPraising my Saviour all the day long");
});

test("parseHymnBatch handles Windows CRLF line endings", () => {
  const input = "1 Amazing grace\r\nLine one\r\nLine two\r\n\r\nChorus: Praise him\r\n\r\n2 Second hymn\r\nVerse one";
  const { hymns, errors } = parseHymnBatch(input, "chewa");
  assert.deepEqual(errors, []);
  assert.equal(hymns.length, 2);
  assert.equal(hymns[0].collection, "chewa");
  assert.equal(hymns[0].verses[0], "Line one\nLine two");
  assert.equal(hymns[0].chorus, "Praise him");
});

test("parseHymnBatch reports line numbers for missing title, duplicate number, and leading text", () => {
  const missingTitle = parseHymnBatch("1\nAmazing grace", "english");
  assert.equal(missingTitle.errors.length, 1);
  assert.equal(missingTitle.errors[0].line, 1);
  assert.match(missingTitle.errors[0].message, /title/i);

  const duplicate = parseHymnBatch("5 First\nLine one\n\n5 Again\nLine two", "english");
  assert.equal(duplicate.errors.length, 1);
  assert.equal(duplicate.errors[0].line, 4);
  assert.match(duplicate.errors[0].message, /5/);

  const leading = parseHymnBatch("Hymnbook copy\n\n1 Amazing grace\nLine one", "english");
  assert.equal(leading.errors.length, 1);
  assert.equal(leading.errors[0].line, 1);
});

test("hymn formatting and preview helpers use plain English without dashes", () => {
  assert.equal(
    hymnMeta({ collection: "english", verse_count: 2, has_chorus: true }),
    "English hymns · 2 verses and chorus",
  );
  assert.equal(
    hymnMeta({ collection: "tumbuka", verse_count: 1, has_chorus: false }),
    "Tumbuka hymns · 1 verse",
  );
  assert.equal(
    hymnOneLine({ collection: "english", number: 1, title: "Sample hymn" }),
    "English hymns 1: Sample hymn",
  );
  assert.equal(formatImportOutcome({ created: 30, updated: 2 }), "30 hymns added, 2 replaced");
  assert.equal(formatImportOutcome({ created: 1, updated: 0 }), "1 hymn added");

  const preview = previewHymnBatch(
    [
      { collection: "english", number: 1, title: "New song", verses: ["a"], chorus: "" },
      { collection: "english", number: 12, title: "Updated song", verses: ["a", "b"], chorus: "c" },
    ],
    [{ collection: "english", number: 12, title: "Old song" }],
  );
  assert.equal(preview[0].status, "New");
  assert.equal(preview[1].status, "Replaces hymn 12");
});

test("Hymns routes reuse T15 patterns with confirm dialog and no JSON.parse or window.confirm", () => {
  const list = read("app/dashboard/(staff)/hymns/page.js");
  assert.match(list, /PageHeader/);
  assert.match(list, /AutoSubmit/);
  assert.match(list, /dash-tabs/);

  const form = read("app/dashboard/(staff)/hymns/hymn-form.js");
  assert.match(form, /useConfirm/);
  assert.match(form, /Members' phones lose it at their next update/);
  assert.doesNotMatch(form, /window\.confirm/);

  const imp = read("app/dashboard/(staff)/hymns/hymn-import-form.js");
  assert.match(imp, /parseHymnBatch/);
  assert.match(imp, /Add these hymns/);
  assert.doesNotMatch(imp, /JSON\.parse/);
});
