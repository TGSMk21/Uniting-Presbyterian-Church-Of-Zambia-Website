// The crest palette (owner's request, 2026-11-09; updated in T13 / U-4, U-10):
// colours come only from the crest, with no gradients, glows, pink, or coloured italic words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("app/globals.css");
const lightTokens = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
const block = css.slice(css.indexOf("===== Crest palette"));
const token = (name) => lightTokens.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1];

test("navy and red are the crest's own colours", () => {
  assert.equal(token("--navy"), "#182868");
  assert.equal(token("--red"), "#c62828");
  assert.equal(token("--heading"), "#182868");
  assert.equal(token("--action"), "#182868");
  assert.match(read("app/dashboard/dashboard.css"), /--d-brand: #182868;/);
  for (const map of ["components/LocatorComponents/church-map.js", "components/AboutComponents/branch-map.js", "components/DashboardComponents/position-map.js"]) {
    assert.match(read(map), /const NAVY = "#182868";/, map);
  }
});

test("the crest palette block comes last and keeps flat crest navy with no glows or pink", () => {
  assert.ok(css.lastIndexOf("===== Crest palette") > css.lastIndexOf("===== Polish layer"));
  assert.match(block, /\.page-banner, \.live-card, \.nat-closing \{ background: var\(--navy\); \}/);
  assert.match(block, /\.daily-verse \{ background: var\(--navy-deep\); \}/);
  assert.match(block, /\.hero-slide \{ background: var\(--navy\); \}/);
  assert.doesNotMatch(css, /f58a96|#2a1838|radial-gradient/);
});

test("italic words in headings inherit the heading colour, never a second colour", () => {
  assert.match(block, /font-style: italic; color: inherit;/);
  assert.equal(token("--em"), undefined);
});

test("red is a small accent on the banner, and its button is warm paper", () => {
  assert.match(block, /\.hero-slide-copy::before \{[^}]*height: 3px;[^}]*background: var\(--red\)/);
  assert.match(css, /\.hero-carousel \.btn-primary \{ background: #faf6ee; color: #182868; \}/);
});
