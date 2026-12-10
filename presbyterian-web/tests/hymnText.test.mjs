import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVerses, versesToText } from "../Utilities/hymnText.mjs";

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
