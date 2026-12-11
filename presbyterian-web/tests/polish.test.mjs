// The design polish layer (owner's request, 2026-11-09; updated in T13 / U-6, U-9, U-23):
// balanced headings, press feedback, an opaque top bar, calm first-slide entrance,
// inline branch strip, and reduced-motion / high-contrast support.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const layer = css.slice(css.indexOf("===== Polish layer"));
const has = (pattern, message) => assert.match(layer, pattern, message);

test("the polish layer exists and comes last, so it can be read or removed as one block", () => {
  assert.ok(css.includes("===== Polish layer"));
  assert.ok(layer.length > 1200);
});

test("headings balance their lines, large type is tightened and body text avoids lone words", () => {
  has(/h1, h2, h3[^{]*\{[^}]*text-wrap: balance/);
  has(/\.hero-slide-title[^{]*\{[^}]*letter-spacing: -0\.015em/);
  has(/p[^{]*\{[^}]*text-wrap: pretty/);
  has(/font-optical-sizing: auto/);
});

test("things react the instant they are pressed, not when released", () => {
  has(/:active[^{]*\{[^}]*transform: scale\(0\.9[5-8]/);
  has(/transition: transform 120ms/);
  has(/-webkit-tap-highlight-color: transparent/);
});

test("the top bar is opaque with no backdrop blur", () => {
  has(/nav\.nav \{[^}]*background: var\(--cream\);/);
  has(/nav\.nav \{[^}]*border-bottom: 1px solid var\(--line\);/);
  assert.doesNotMatch(css, /backdrop-filter/);
});

test("first banner slide words fade up cleanly without blur", () => {
  has(/@keyframes hero-rise \{ from \{ opacity: 0; transform: translateY\(8px\); \}/);
  has(/\.hero-carousel\[data-initial\] \.hero-slide\[data-current\] \.hero-slide-title \{ animation: hero-rise 360ms ease-out 0ms backwards; \}/);
  has(/\.hero-carousel\[data-initial\] \.hero-slide\[data-current\] \.hero-slide-text \{ animation: hero-rise 360ms ease-out 60ms backwards; \}/);
  assert.doesNotMatch(layer, /filter: blur/);
});

test("reduced motion and increased contrast are honoured", () => {
  has(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
  has(/prefers-contrast: more/);
});
