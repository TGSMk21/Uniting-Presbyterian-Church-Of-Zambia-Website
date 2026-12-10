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
