import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SECTIONS } from "../Utilities/branchContent.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("auto-submit component guards select arrow keys, debounces search 500 ms, and keeps a noscript submit button", () => {
  const source = read("components/DashboardComponents/auto-submit.js");
  assert.match(source, /"use client"/);
  assert.match(source, /ArrowDown/);
  assert.match(source, /ArrowUp/);
  assert.match(source, /500/);
  assert.match(source, /<noscript>/);
  assert.match(source, /type="submit"/);
  assert.match(source, /requestSubmit/);
});

test("sort labels use plain English without en dashes", () => {
  for (const [name, spec] of Object.entries(SECTIONS)) {
    for (const sort of spec.sorts || []) {
      assert.doesNotMatch(sort.label, /[–—]/, `${name} sort "${sort.label}" has a dash`);
    }
  }
  assert.ok(SECTIONS.sermons.sorts.some((s) => s.label === "Title, A to Z"));
});

test("filter forms use AutoSubmit and have no Apply or Show submit buttons", () => {
  const files = [
    "app/dashboard/(staff)/content/[branch]/[section]/page.js",
    "app/dashboard/(staff)/staff/page.js",
    "app/dashboard/(staff)/history/page.js",
    "app/dashboard/(staff)/content/[branch]/media/page.js",
  ];
  for (const file of files) {
    const source = read(file);
    assert.match(source, /AutoSubmit/, `${file} should use AutoSubmit`);
    assert.doesNotMatch(source, />Apply<|>Show</, `${file} still has Apply or Show button`);
  }
});
