// Switching the in-app Reduce motion toggle sets data-motion="reduce" and components honour MotionConfig (T12, C1 / U-53).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyReduceMotion } from "../src/lib/useSettings.js";

test("switching Reduce motion on sets data-motion=\"reduce\" and off clears it", () => {
  const doc = { documentElement: { dataset: {} } };
  applyReduceMotion(true, doc);
  assert.equal(doc.documentElement.dataset.motion, "reduce");
  applyReduceMotion(false, doc);
  assert.equal(doc.documentElement.dataset.motion, "");
});

test("base.css repeats reduced-motion rules under :root[data-motion=\"reduce\"]", () => {
  const css = readFileSync(new URL("../src/design/base.css", import.meta.url), "utf8");
  assert.match(css, /:root\[data-motion="reduce"\]/);
});

test("components use useReducedMotionConfig instead of useReducedMotion", () => {
  const files = [
    "src/components/Sheet.jsx",
    "src/screens/Page.jsx",
    "src/screens/FirstRun.jsx",
    "src/components/Crest.jsx",
    "src/screens/Opening.jsx",
    "src/screens/Hymns.jsx",
    "src/App.jsx",
  ];
  for (const rel of files) {
    const src = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /\buseReducedMotion\b/, `${rel} still calls useReducedMotion`);
    assert.match(src, /\buseReducedMotionConfig\b/, `${rel} should use useReducedMotionConfig`);
  }
});
