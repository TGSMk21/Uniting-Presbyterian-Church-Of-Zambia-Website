// WCAG AA (4.5:1) contrast checks for muted text tokens on website and dashboard (T12, Part D / U-21).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const globalsCss = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const dashboardCss = readFileSync(new URL("../app/dashboard/dashboard.css", import.meta.url), "utf8");

function block(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : "";
}

function token(css, name) {
  return css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
}

function luminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const f = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("website --muted meets 4.5:1 on --cream in light theme", () => {
  const root = block(globalsCss, ":root");
  const muted = token(root, "muted");
  const cream = token(root, "cream");
  assert.ok(muted && cream, "missing --muted or --cream in :root");
  const ratio = contrast(muted, cream);
  assert.ok(ratio >= 4.5, `--muted (${muted}) on --cream (${cream}) is ${ratio.toFixed(2)}:1 < 4.5`);
});

test("dashboard --d-text-3 meets 4.5:1 on --d-bg and on white", () => {
  const dash = block(dashboardCss, ".dash");
  const text3 = token(dash, "d-text-3");
  const bg = token(dash, "d-bg");
  const surface = token(dash, "d-surface") || "#ffffff";
  assert.ok(text3 && bg, "missing --d-text-3 or --d-bg in .dash");
  const onBg = contrast(text3, bg);
  const onWhite = contrast(text3, surface);
  assert.ok(onBg >= 4.5, `--d-text-3 (${text3}) on --d-bg (${bg}) is ${onBg.toFixed(2)}:1 < 4.5`);
  assert.ok(onWhite >= 4.5, `--d-text-3 (${text3}) on white (${surface}) is ${onWhite.toFixed(2)}:1 < 4.5`);
});
