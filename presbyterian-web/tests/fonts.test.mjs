// The fonts ship with the site and are registered under next/font's own names, so a rule
// that names a font directly ('Playfair Display') gets the browser's plain fallback instead.
// Every rule uses the CSS variables. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("each font has a CSS variable, set on the page", () => {
  const fonts = read("app/fonts.js");
  for (const name of ["--font-inter", "--font-playfair", "--font-cormorant"]) {
    assert.match(fonts, new RegExp(`variable: "${name}"`), name);
  }
  assert.match(read("app/layout.js"), /\$\{inter\.variable\} \$\{playfair\.variable\} \$\{cormorant\.variable\}/);
});

test("no style names a font directly", () => {
  for (const path of ["app/globals.css", "app/dashboard/dashboard.css"]) {
    const css = read(path);
    assert.doesNotMatch(css, /font-family:[^;]*["'](Inter|Playfair Display|Cormorant Garamond)["']/, path);
    assert.doesNotMatch(css, /font-family:\s*(Inter|Playfair Display|Cormorant Garamond)\b/, path);
  }
});

test("national and sermon headings use the serif fonts through their variables", () => {
  const css = read("app/globals.css");
  for (const selector of [".nat-h1", ".nat-h2", ".nat-closing-title", ".nat-event-day", ".nat-event-title", ".sermon-title", ".sermon-about-title", ".sermon-related-title"]) {
    const rule = css.match(new RegExp(`\\n${selector.replace(".", "\\.")} \\{[^}]*\\}`))?.[0] ?? "";
    assert.match(rule, /font-family: var\(--font-playfair\)/, selector);
  }
  assert.match(css.match(/\n\.nat-manifesto-text \{[^}]*\}/)?.[0] ?? "", /font-family: var\(--font-cormorant\)/);
});
