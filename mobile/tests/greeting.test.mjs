import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BLESSINGS, DAY_SALUTATIONS, LOCAL_SALUTATIONS, PARTS, SALUTATIONS, SEASON_BLESSINGS, SUNDAY_BLESSINGS,
  fillName, partOfDay, pickGreetingSync,
} from "../src/lib/greeting.js";

const at = (hour, minute = 0) => new Date(2026, 10, 18, hour, minute); // a Wednesday in Ordinary Time

function memoryStorage() {
  const store = {};
  return { store, getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
}

function seq(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("five parts of the day by the phone's clock", () => {
  assert.equal(partOfDay(at(5)), "early-morning");
  assert.equal(partOfDay(at(7, 59)), "early-morning");
  assert.equal(partOfDay(at(8)), "morning");
  assert.equal(partOfDay(at(11, 59)), "morning");
  assert.equal(partOfDay(at(12)), "afternoon");
  assert.equal(partOfDay(at(16, 59)), "afternoon");
  assert.equal(partOfDay(at(17)), "evening");
  assert.equal(partOfDay(at(21, 59)), "evening");
  assert.equal(partOfDay(at(22)), "night");
  assert.equal(partOfDay(at(2)), "night");
  assert.equal(partOfDay(at(4, 59)), "night");
  assert.deepEqual(PARTS, ["early-morning", "morning", "afternoon", "evening", "night"]);
});

const REF_RE = /^(\d )?[A-Z][a-z]+( [A-Z][a-z]+)* \d+:\d+$/;

const allBlessings = () => [
  ...Object.values(DAY_SALUTATIONS).map((d) => d.blessing),
  ...Object.values(BLESSINGS).flat(),
  ...SUNDAY_BLESSINGS,
  ...Object.values(SEASON_BLESSINGS).flat(),
];

const allLines = () => [
  ...Object.values(SALUTATIONS),
  ...Object.values(LOCAL_SALUTATIONS).flat().map((l) => l.text),
  ...Object.values(DAY_SALUTATIONS).map((d) => d.text),
  ...allBlessings().map((b) => b.text),
];

test("every line is short, plain and follows the house style", () => {
  for (const line of allLines()) {
    assert.equal(typeof line, "string");
    assert.ok(line.length <= 80, `too long: ${line}`);
    assert.ok(!line.includes("—"), `em dash: ${line}`);
    assert.ok(!line.includes("!"), `exclamation mark: ${line}`);
    assert.ok(!/\b(awesome|amazing|super|hallelujah)\b/i.test(line), `cliché: ${line}`);
  }
});

test("every blessing carries a valid Scripture reference or null for liturgy", () => {
  for (const b of allBlessings()) {
    assert.equal(typeof b, "object");
    assert.equal(typeof b.text, "string");
    assert.ok(b.ref === null || REF_RE.test(b.ref), `bad ref: ${JSON.stringify(b)}`);
  }
});

test("each part of the day has at least 8 blessings, with no repeats", () => {
  for (const part of PARTS) {
    assert.ok(BLESSINGS[part].length >= 8, part);
    const texts = BLESSINGS[part].map((b) => b.text);
    assert.equal(new Set(texts).size, texts.length, `${part} has a duplicate`);
  }
});

test("a missing name reads cleanly in every salutation", () => {
  const salutations = [
    ...Object.values(SALUTATIONS),
    ...Object.values(LOCAL_SALUTATIONS).flat().map((l) => l.text),
    ...Object.values(DAY_SALUTATIONS).map((d) => d.text),
  ];
  for (const text of salutations) {
    const empty = fillName(text, "");
    for (const bad of [", .", ", ?", ", ,", ", !", ",.", ",?", "  "]) assert.ok(!empty.includes(bad), `${empty} has "${bad}"`);
    assert.ok(fillName(text, "Mary").includes("Mary"), text);
  }
  assert.equal(fillName("Good morning, {name}.", ""), "Good morning.");
  assert.equal(fillName("Mwauka bwanji, {name}?", ""), "Mwauka bwanji?");
});

test("an ordinary weekday morning: the English salutation and a morning blessing", () => {
  const g = pickGreetingSync(at(9), "Mary", memoryStorage(), () => 0.9);
  assert.equal(g.salutation, "Good morning, Mary.");
  assert.equal(g.gloss, "");
  assert.ok(BLESSINGS.morning.some((b) => b.text === g.blessing.text && b.ref === g.blessing.ref));
});

test("sometimes a local-language salutation, always with its meaning", () => {
  const g = pickGreetingSync(at(9), "Mary", memoryStorage(), seq([0.1, 0, 0.9, 0.5]));
  assert.equal(g.salutation, "Mwauka bwanji, Mary?");
  assert.equal(g.gloss, "Good morning, in Nyanja");
});

test("evenings and nights stay in English", () => {
  for (const hour of [19, 23]) {
    const g = pickGreetingSync(at(hour), "Mary", memoryStorage(), () => 0);
    assert.equal(g.gloss, "");
  }
  assert.equal(pickGreetingSync(at(23), "Mary", memoryStorage(), () => 0).salutation, "Peace to you tonight, Mary.");
});

test("special days have their own salutation", () => {
  const christmas = pickGreetingSync(new Date(2026, 11, 25, 10), "Mary", memoryStorage(), () => 0);
  assert.equal(christmas.salutation, "Happy Christmas, Mary.");
  assert.equal(christmas.blessing.text, "Unto us a child is born, unto us a son is given.");
  assert.equal(christmas.blessing.ref, "Isaiah 9:6");
  const easter = pickGreetingSync(new Date(2027, 2, 28, 9), "Mary", memoryStorage(), () => 0);
  assert.equal(easter.salutation, "Christ is risen, Mary.");
  assert.equal(easter.blessing.text, "The Lord is risen indeed.");
  assert.equal(easter.blessing.ref, "Luke 24:34");
});

test("Sunday mornings use the Sunday lines", () => {
  const g = pickGreetingSync(new Date(2026, 10, 15, 9), "Mary", memoryStorage(), seq([0.9, 0.1, 0]));
  assert.ok(SUNDAY_BLESSINGS.some((b) => b.text === g.blessing.text && b.ref === g.blessing.ref), g.blessing.text);
});

test("Advent weekdays can use the Advent lines", () => {
  const g = pickGreetingSync(new Date(2026, 11, 9, 9), "Mary", memoryStorage(), seq([0.9, 0.1, 0]));
  assert.ok(SEASON_BLESSINGS.advent.some((b) => b.text === g.blessing.text && b.ref === g.blessing.ref), g.blessing.text);
});

test("the same blessing never shows twice in a row", () => {
  const storage = memoryStorage();
  let last = null;
  for (let i = 0; i < 50; i += 1) {
    const g = pickGreetingSync(at(15), "Mary", storage, () => 0.99);
    assert.notEqual(g.blessing.text, last);
    last = g.blessing.text;
  }
});

test("works when storage is missing or throws", () => {
  const throwing = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(pickGreetingSync(at(9), "Mary", throwing, () => 0.9).salutation, "Good morning, Mary.");
  assert.equal(pickGreetingSync(at(9), "", undefined, () => 0.9).salutation, "Good morning.");
});
