// The app's words follow the church's style: plain English, no dashes as punctuation,
// "branch" not "congregation", and no vague or technical error messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../src", import.meta.url).pathname;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|jsx?)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const RULES = [
  [/[–—]/, "an en or em dash"],
  [/congregation/i, "the word congregation (say branch)"],
  [/something went wrong/i, "a vague error message"],
  [/an error occurred|unexpected error|error code|stack trace/i, "a technical error message"],
  [/Smoothness test/, "the removed Smoothness test"],
  [/\b(oops|whoops)\b/i, "a casual error message"],
];

test("no file in src breaks the wording rules", () => {
  const problems = [];
  for (const file of files(ROOT)) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      for (const [pattern, what] of RULES) {
        if (pattern.test(line)) problems.push(`${file.slice(ROOT.length + 1)}:${i + 1} has ${what}`);
      }
    });
  }
  assert.deepEqual(problems, []);
});

test("the church's name is written in full the same way everywhere", () => {
  for (const file of files(ROOT)) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /Uniting Presbyterian Church of Zambia/, `${file} says "of Zambia"`);
  }
});
