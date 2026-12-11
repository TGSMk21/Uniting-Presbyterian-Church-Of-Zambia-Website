// Branch picker caps the visible list at 6 rows while searching every branch (T12, C6 / U-15).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_VISIBLE_BRANCHES, visibleBranches } from "../src/lib/branchPicker.js";

const sixty = Array.from({ length: 60 }, (_, i) => ({
  slug: `branch-${i + 1}`,
  name: `Branch ${i + 1}`,
}));

test("with 60 branches and an empty search, the picker renders 6 rows and flags that more exist", () => {
  const result = visibleBranches(sixty, "");
  assert.equal(MAX_VISIBLE_BRANCHES, 6);
  assert.equal(result.items.length, 6);
  assert.equal(result.hasMore, true);
  assert.deepEqual(result.items.map((b) => b.slug), [
    "branch-1", "branch-2", "branch-3", "branch-4", "branch-5", "branch-6",
  ]);
});

test("searching covers every branch beyond the first 6", () => {
  const result = visibleBranches(sixty, "branch 55");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].slug, "branch-55");
  assert.equal(result.hasMore, false);
});

test("with 6 or fewer branches, all show and hasMore is false", () => {
  const result = visibleBranches(sixty.slice(0, 6), "");
  assert.equal(result.items.length, 6);
  assert.equal(result.hasMore, false);
});

test("BranchPicker uses branch wording and caps rendered rows via visibleBranches", () => {
  const src = readFileSync(new URL("../src/components/BranchPicker.jsx", import.meta.url), "utf8");
  assert.match(src, /placeholder="Search for your branch"/);
  assert.match(src, /No branch matches/);
  assert.match(src, /Search to find your branch/);
  assert.match(src, /visibleBranches\(/);
  assert.doesNotMatch(src, /congregation/i);
});
