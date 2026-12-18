// The stream proof screen (T30) is closed in every build but the stream-proof one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the proof screen goes home unless the build names a test server", () => {
  const screen = readFileSync(new URL("../src/app/live-proof.tsx", import.meta.url), "utf8");
  assert.match(screen, /const TARGET = String\(process\.env\.EXPO_PUBLIC_STREAM_PROOF_URL \|\| ""\)/);
  assert.match(screen, /if \(!TARGET\) return <Redirect href="\/" \/>;/);
  // Members' build settings never name one.
  const workflow = readFileSync(new URL("../../.github/workflows/android-app.yml", import.meta.url), "utf8");
  assert.doesNotMatch(workflow, /STREAM_PROOF/);
});
