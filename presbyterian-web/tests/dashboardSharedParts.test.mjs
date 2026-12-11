// T15 Part A: shared dashboard parts (PageHeader, FormPage, EmptyState, StatusChip, sticky save bar).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const fromWeb = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(fromWeb(path), "utf8");

test("shared dashboard components exist", () => {
  for (const name of ["page-header.js", "form-page.js", "empty-state.js", "status-chip.js"]) {
    assert.ok(existsSync(fromWeb(`components/DashboardComponents/${name}`)), `missing ${name}`);
  }
});

test("sticky save bar is opaque --d-surface and forms leave bottom clearance", () => {
  const css = read("app/dashboard/dashboard.css");
  assert.match(css, /\.dash-savebar\s*\{[^}]*background:\s*var\(--d-surface\)/);
  assert.doesNotMatch(css, /\.dash-savebar\s*\{[^}]*backdrop-filter/);
  assert.doesNotMatch(css, /div\.dash-savebar\s*\{[^}]*backdrop-filter/);
  assert.match(css, /padding-bottom:\s*calc\(var\(--savebar-h,\s*4\.5rem\)\s*\+\s*1rem\)/);
});

test("empty states are left-aligned with no dashed box", () => {
  const css = read("app/dashboard/dashboard.css");
  const match = css.match(/\.dash-empty\s*\{[^}]*\}/);
  assert.ok(match, "expected .dash-empty rule");
  assert.doesNotMatch(match[0], /border:[^;]*dashed/);
  assert.doesNotMatch(match[0], /text-align:\s*center/);
});

test("status chip tones exist in dashboard.css", () => {
  const css = read("app/dashboard/dashboard.css");
  for (const tone of ["danger", "warning", "neutral", "info"]) {
    assert.match(css, new RegExp(`\\.dash-badge-${tone}\\b`), `missing .dash-badge-${tone}`);
  }
});

test("every optional marker in dashboard and workspace forms uses (optional)", () => {
  const files = [
    "components/WorkspaceComponents/meeting-form.js",
    "components/WorkspaceComponents/document-form.js",
    "components/WorkspaceComponents/deliverable-panel.js",
    "components/WorkspaceComponents/written-editor.js",
    "components/WorkspaceComponents/document-owner.js",
  ];
  for (const file of files) {
    assert.doesNotMatch(read(file), /className="dash-optional">optional</, `${file} should use (optional)`);
  }
});
