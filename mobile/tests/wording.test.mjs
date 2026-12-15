import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const srcDir = fileURLToPath(new URL("../src", import.meta.url));

function jsxFiles(folder) {
  const dir = join(srcDir, folder);
  return readdirSync(dir)
    .filter((name) => name.endsWith(".jsx"))
    .sort()
    .map((name) => join(folder, name));
}

function stripComments(source) {
  const withoutBlocks = source.replace(/\/\*[\s\S]*?\*\//g, "");
  return withoutBlocks
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      return !trimmed.startsWith("//") && !trimmed.startsWith("{/*");
    })
    .join("\n");
}

test("no em dashes in user-facing app wording", () => {
  const targets = [
    ...jsxFiles("screens"),
    ...jsxFiles("components"),
    "lib/greeting.js",
    "lib/phoneMake.js",
    "lib/reminders.js",
  ];
  for (const rel of targets) {
    const cleaned = stripComments(readFileSync(join(srcDir, rel), "utf8"));
    assert.doesNotMatch(cleaned, /—/, `${rel} contains an em dash`);
  }
});

// T24: every sentence the app can show is plain and says what to do.
function allSourceFiles(folder = "") {
  const dir = join(srcDir, folder);
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = folder ? join(folder, entry.name) : entry.name;
    if (entry.isDirectory()) return allSourceFiles(rel);
    return /\.(jsx?|mjs)$/.test(entry.name) ? [rel] : [];
  });
}

function sentences(source) {
  const found = [];
  for (const match of stripComments(source).matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
    const text = match[2];
    // A sentence a person reads: starts with a capital, has a space, ends like a sentence.
    if (/^[A-Z][^]*\s[^]*[.?]$/.test(text) && !/^[A-Z_]+$/.test(text)) found.push(text);
  }
  return found;
}

const TECHNICAL = /\bError\b|Exception|undefined|\bnull\b|\bNaN\b|http \d|\bHTTP\b|status code|\b[45]\d\d\b|stack|[–—]|!/;

test("app messages never show technical words, and never stop at 'something went wrong'", () => {
  let checked = 0;
  for (const rel of allSourceFiles()) {
    for (const text of sentences(readFileSync(join(srcDir, rel), "utf8"))) {
      checked += 1;
      assert.doesNotMatch(text, TECHNICAL, `${rel}: technical words in "${text}"`);
      assert.doesNotMatch(text, /went wrong\.( Please)?( try again\.)?$/i, `${rel}: "${text}" gives no next step`);
    }
  }
  assert.ok(checked > 100, `only ${checked} sentences found`);
});
