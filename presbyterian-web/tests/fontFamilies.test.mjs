// Every CSS font-family must use a next/font variable or generic family, never a quoted
// literal font name that silently falls back to Times (T12, A1 / U-2). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const FILES = [
  "app/globals.css",
  "app/dashboard/dashboard.css",
];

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

test("root layout applies the next/font CSS variables", () => {
  const layout = readFileSync(new URL("../app/layout.js", import.meta.url), "utf8");
  assert.match(layout, /playfair\.variable/);
  assert.match(layout, /cormorant\.variable/);
  assert.match(layout, /inter\.className/);
});
