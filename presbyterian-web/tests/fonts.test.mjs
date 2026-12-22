// Unified Apple HIG typography (apple-design-skill › typography.md & tokens.md):
// the site loads one variable typeface (--font-inter) paired with Apple's system font
// stack (--font-sans / --font-display), with zero Playfair or Cormorant font mixing.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("a single variable font is loaded and exposed on the root html element", () => {
  const fonts = read("app/fonts.js");
  assert.match(fonts, /variable: "--font-inter"/);
  assert.doesNotMatch(fonts, /--font-playfair|--font-cormorant|playfair-display|cormorant-garamond/i);
  const layout = read("app/layout.js");
  assert.match(layout, /className=\{inter\.variable\}/);
  assert.doesNotMatch(layout, /playfair|cormorant/i);
});

test("no stylesheet names a bundled font directly or mixes serif fonts back in", () => {
  for (const path of ["app/globals.css", "app/dashboard/dashboard.css"]) {
    const css = read(path);
    assert.doesNotMatch(css, /font-family:[^;]*["'](Inter|Playfair Display|Cormorant Garamond)["']/, path);
    assert.doesNotMatch(css, /font-family:\s*(Inter|Playfair Display|Cormorant Garamond)\b/, path);
    assert.doesNotMatch(css, /--font-playfair|--font-cormorant/, path);
  }
});

test("Apple HIG unified font tokens and display rules govern headings and quotes", () => {
  const css = read("app/globals.css");
  assert.match(css, /--font-sans:\s*-apple-system,\s*BlinkMacSystemFont,\s*"SF Pro Text",\s*var\(--font-inter\)/);
  assert.match(css, /--font-display:\s*-apple-system,\s*BlinkMacSystemFont,\s*"SF Pro Display",\s*var\(--font-inter\)/);
  for (const selector of [".nat-h1", ".nat-h2", ".nat-closing-title", ".nat-manifesto-text", ".nat-event-day", ".nat-event-title", ".sermon-title", ".sermon-about-title", ".sermon-related-title"]) {
    const rule = css.match(new RegExp(`\\n${selector.replace(".", "\\.")} \\{[^}]*\\}`))?.[0] ?? "";
    assert.match(rule, /font-family: var\(--font-display\)/, selector);
  }
  assert.match(read("app/dashboard/dashboard.css"), /\.dash-preview-title \{[^}]*font-family: var\(--font-display\)/);
});
