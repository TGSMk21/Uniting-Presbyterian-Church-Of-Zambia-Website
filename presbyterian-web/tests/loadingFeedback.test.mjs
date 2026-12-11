import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("dashboard routes have loading.js rendering the flat PageHeader + 3-row skeleton", () => {
  const routes = [
    "app/dashboard/(staff)/loading.js",
    "app/dashboard/(staff)/meetings/loading.js",
    "app/dashboard/(staff)/content/[branch]/[section]/loading.js",
    "app/dashboard/(staff)/history/loading.js",
  ];
  for (const route of routes) {
    const src = read(route);
    assert.match(src, /LoadingSkeleton/, `${route} should render LoadingSkeleton`);
  }
  const skeleton = read("components/DashboardComponents/loading-skeleton.js");
  assert.match(skeleton, /aria-busy="true"/);
  const css = read("app/dashboard/dashboard.css");
  assert.match(css, /\.dash-skeleton-block\s*\{[^}]*--d-neutral-bg/);
  // No shimmer animation on skeleton blocks
  assert.doesNotMatch(css, /\.dash-skeleton[^}]*animation/i);
});

test("dashboard-shell uses useLinkStatus with a 300 ms delayed spinner, reduced-motion stop, and screen-reader Loading text", () => {
  const shell = read("components/DashboardComponents/dashboard-shell.js");
  assert.match(shell, /useLinkStatus/);
  assert.match(shell, />Loading</);
  const css = read("app/dashboard/dashboard.css");
  assert.match(css, /300ms/);
  assert.match(css, /\.dash-spinner/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.dash-spinner\s*\{\s*animation:\s*none/);
});
