// Flat colour and quiet motion on the public site (T13, Part D / U-10, U-18, U-20, U-22).
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

test("globals.css contains none of the removed generic styles or animations", () => {
  const patterns = [
    { name: "transition: all", re: /transition\s*:\s*all\b/i },
    { name: "@keyframes pulse", re: /@keyframes\s+pulse\b/i },
    { name: "hero-drift", re: /hero-drift/i },
    { name: "backdrop-filter", re: /backdrop-filter/i },
    { name: "#2a1838", re: /#2a1838/i },
  ];
  const offenders = [];
  css.split("\n").forEach((line, index) => {
    for (const { name, re } of patterns) {
      if (re.test(line)) offenders.push(`globals.css:${index + 1} (${name}): ${line.trim()}`);
    }
  });
  assert.deepEqual(offenders, [], `Found forbidden generic styles:\n${offenders.join("\n")}`);
});
