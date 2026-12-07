import { test } from "node:test";
import assert from "node:assert/strict";
import { churchSeason, easterDate, seasonLine } from "../src/lib/season.js";

const d = (y, m, day) => new Date(y, m - 1, day, 10);

test("Easter falls on the right Sunday", () => {
  assert.deepEqual(easterDate(2024), [2, 31]);
  assert.deepEqual(easterDate(2025), [3, 20]);
  assert.deepEqual(easterDate(2026), [3, 5]);
  assert.deepEqual(easterDate(2027), [2, 28]);
  assert.deepEqual(easterDate(2038), [3, 25]);
});

test("Advent starts on the fourth Sunday before Christmas and counts its weeks", () => {
  assert.equal(churchSeason(d(2026, 11, 28)).season, "ordinary");
  assert.equal(seasonLine(d(2026, 11, 29)), "First week of Advent");
  assert.equal(seasonLine(d(2026, 12, 7)), "Second week of Advent");
  assert.equal(seasonLine(d(2026, 12, 20)), "Fourth week of Advent");
  assert.equal(seasonLine(d(2026, 12, 24)), "Christmas Eve");
  // Christmas Day on a Sunday: Advent starts four Sundays earlier.
  assert.equal(seasonLine(d(2022, 11, 27)), "First week of Advent");
});

test("Christmas runs to the fifth of January, then Epiphany", () => {
  assert.equal(seasonLine(d(2026, 12, 25)), "Christmas Day");
  assert.equal(seasonLine(d(2026, 12, 30)), "Christmas");
  assert.equal(seasonLine(d(2027, 1, 1)), "New Year's Day");
  assert.equal(seasonLine(d(2027, 1, 5)), "Christmas");
  assert.equal(seasonLine(d(2027, 1, 6)), "Epiphany");
  assert.equal(seasonLine(d(2027, 1, 20)), "Season after Epiphany");
});

test("Lent, Holy Week, Easter and Pentecost in 2026", () => {
  assert.equal(seasonLine(d(2026, 2, 18)), "Ash Wednesday");
  assert.equal(seasonLine(d(2026, 2, 19)), "First week of Lent");
  assert.equal(seasonLine(d(2026, 2, 22)), "First week of Lent");
  assert.equal(seasonLine(d(2026, 3, 1)), "Second week of Lent");
  assert.equal(seasonLine(d(2026, 3, 29)), "Palm Sunday");
  assert.equal(seasonLine(d(2026, 3, 31)), "Holy Week");
  assert.equal(seasonLine(d(2026, 4, 3)), "Good Friday");
  assert.equal(seasonLine(d(2026, 4, 5)), "Easter Day");
  assert.equal(seasonLine(d(2026, 4, 13)), "Second week of Easter");
  assert.equal(seasonLine(d(2026, 5, 14)), "Ascension Day");
  assert.equal(seasonLine(d(2026, 5, 24)), "Pentecost");
  assert.equal(seasonLine(d(2026, 5, 31)), "Trinity Sunday");
  assert.equal(seasonLine(d(2026, 7, 15)), "Ordinary Time");
});

test("every day of three years gets a season and a line", () => {
  for (let t = new Date(2026, 0, 1); t < new Date(2029, 0, 1); t.setDate(t.getDate() + 1)) {
    const line = seasonLine(t);
    assert.ok(line && !line.includes("undefined"), `${t.toDateString()}: ${line}`);
  }
});
