// No tracked-uppercase styles and no font-size below 0.75rem under src/design/ (T14, Part B7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const designDir = fileURLToPath(new URL("../src/design", import.meta.url));
const cssFiles = readdirSync(designDir).filter((name) => name.endsWith(".css")).sort();

test("no CSS file under src/design/ uses text-transform: uppercase", () => {
  for (const name of cssFiles) {
    const css = readFileSync(join(designDir, name), "utf8");
    assert.doesNotMatch(css, /text-transform\s*:\s*uppercase/i, `${name} contains text-transform: uppercase`);
  }
});

test("no CSS file under src/design/ sets a font-size or type token below 0.75rem", () => {
  for (const name of cssFiles) {
    const css = readFileSync(join(designDir, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of css.matchAll(/(?:font-size|--t-[a-z-]+)\s*:\s*([0-9.]+)(rem|px)/gi)) {
      const value = Number(match[1]);
      const unit = match[2].toLowerCase();
      const rem = unit === "rem" ? value : value / 16;
      assert.ok(rem >= 0.75, `${name} has ${match[0]} (< 0.75rem)`);
    }
  }
});
