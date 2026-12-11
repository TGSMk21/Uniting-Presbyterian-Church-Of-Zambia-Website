// Every CSS font-family must use a next/font variable or generic family, never a quoted
// literal font name (T12, A1 / U-2), and the site uses Newsreader + Libre Franklin only
// (T13, Part A / U-3). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FILES = [
  "app/globals.css",
  "app/dashboard/dashboard.css",
];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx|mjs|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test("no font-family rule starts with a quoted literal family name", () => {
  const offenders = [];
  for (const rel of FILES) {
    const css = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
    const lines = css.split("\n");
    lines.forEach((line, index) => {
      const match = line.match(/font-family\s*:\s*([^;]+)/i);
      if (!match) return;
      const first = match[1].split(",")[0].trim();
      if (/^['"]/.test(first)) {
        offenders.push(`${rel}:${index + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(offenders, [], `Found quoted literal font-family rules:\n${offenders.join("\n")}`);
});

test("no Playfair, Cormorant, or Inter references remain in app/ or components/", () => {
  const forbidden = /font-playfair|font-cormorant|Playfair|Cormorant|\bInter\b/;
  const offenders = [];
  for (const dir of ["app", "components"]) {
    for (const file of walk(join(ROOT, dir))) {
      const text = readFileSync(file, "utf8");
      text.split("\n").forEach((line, index) => {
        if (forbidden.test(line)) {
          offenders.push(`${file.slice(ROOT.length)}:${index + 1}: ${line.trim()}`);
        }
      });
    }
  }
  assert.deepEqual(offenders, [], `Found removed typeface references:\n${offenders.join("\n")}`);
});

test("root layout applies the Newsreader and Libre Franklin variables and lang en-GB", () => {
  const layout = readFileSync(new URL("../app/layout.js", import.meta.url), "utf8");
  const fonts = readFileSync(new URL("../app/fonts.js", import.meta.url), "utf8");
  assert.match(fonts, /variable:\s*"--font-serif"/);
  assert.match(fonts, /variable:\s*"--font-sans"/);
  assert.match(layout, /newsreader\.variable/);
  assert.match(layout, /libreFranklin\.variable/);
  assert.match(layout, /lang="en-GB"/);
});
