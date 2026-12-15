import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { trouble, WAIT } from "../Utilities/problems.mjs";

// T24: failures say what happened, what to do, and who can help.
test("a failure says who can help, with the crash reference when the API gave one", () => {
  const base = "Nothing was saved. Please try again in a moment.";
  assert.equal(trouble(base, 500, null), `${base} If it keeps happening, tell the church office.`);
  assert.equal(trouble(base, 0, null), `${base} If it keeps happening, tell the church office.`);
  assert.equal(trouble(base, 500, { detail: "x", reference: "E-7F3K2Q" }),
    `${base} If it keeps happening, tell the church office this reference: E-7F3K2Q.`);
  assert.equal(trouble(base, 500, { reference: "<script>" }), `${base} If it keeps happening, tell the church office.`,
    "only a real reference is shown");
});

test("too many tries says how long to wait", () => {
  assert.equal(trouble("x", 429, { detail: "Too many tries in a short time. Wait 37 seconds, then try again." }),
    "Too many tries in a short time. Wait 37 seconds, then try again.");
  assert.equal(trouble("x", 429, null), WAIT);
});

const root = fileURLToPath(new URL("..", import.meta.url));
function files(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) return files(rel);
    return /\.(js|mjs|jsx)$/.test(name) ? [rel] : [];
  });
}

const TECHNICAL = /\bError\b|Exception|undefined|\bnull\b|\bNaN\b|http \d|\bHTTP\b|status code|\(error|\b[45]\d\d\b|[–—]|!/;

test("every message the dashboard and site can show is plain and gives a next step", () => {
  let checked = 0;
  for (const rel of [...files("app"), ...files("Utilities"), ...files("components")]) {
    const source = readFileSync(join(root, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const match of source.matchAll(/(?<=(?:error|message|other|detail)\s*[:=(]\s*|trouble\(\s*|return\s+|\?\s*|\|\|\s*)(["'`])([A-Z](?:(?!\1)[^\\\n]|\\.)*\s(?:(?!\1)[^\\\n]|\\.)*[.?])\1/g)) {
      const text = match[2];
      if (!/(n't|not|no longer|out of date|Too many|Please|Choose|Enter|Use)/.test(text)) continue; // only failure messages
      checked += 1;
      assert.doesNotMatch(text, TECHNICAL, `${rel}: technical words in "${text}"`);
      assert.doesNotMatch(text, /^This can't be \w+\.$|^You can't do (this|that) here\.$|went wrong\.( Please try again\.)?$/,
        `${rel}: "${text}" doesn't say why or what to do`);
    }
  }
  assert.ok(checked > 80, `only ${checked} messages found`);
});
