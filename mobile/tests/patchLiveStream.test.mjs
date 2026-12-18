// The streaming library's fix (scripts/patch-live-stream.mjs, T30 stream proof run 4): when the
// connection fails or drops, the encoders and microphone stop, so trying again can't crash the app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PUBLISHER, VERSION, patchPublisher } from "../scripts/patch-live-stream.mjs";

const installed = readFileSync(PUBLISHER, "utf8");

test("npm install patches the installed library, which is the pinned version", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.dependencies["expo-live-stream"], VERSION);
  assert.equal(pkg.scripts.postinstall, "node scripts/patch-live-stream.mjs");
  assert.match(installed, /private fun stopEncoders\(\)/);
});

test("a failed, dropped or refused connection stops the encoders, and so does starting again", () => {
  for (const callback of ["onConnectionFailed(reason: String)", "onAuthError()"]) {
    const body = installed.slice(installed.indexOf(`override fun ${callback}`)).split("\n  }\n")[0];
    assert.match(body, /isStreaming = false\n\s+stopEncoders\(\)/, callback);
  }
  const dropped = installed.slice(installed.indexOf("override fun onDisconnect()")).split("\n  }\n")[0];
  assert.match(dropped, /stopEncoders\(\)/);
  assert.match(installed, /try \{\n\s+stopEncoders\(\)\n\s+val rotation = /);
});

test("End, the background and leaving the screen check the encoders' own state", () => {
  assert.match(installed, /if \(!isStreaming\) \{ stopEncoders\(\); return \}/);
  assert.match(installed, /if \(isStreaming \|\| camera\.isStreaming\) \{ camera\.stopStream\(\)/);
  assert.match(installed, /if \(isStreaming \|\| rtmpCamera\?\.isStreaming == true\) rtmpCamera\?\.stopStream\(\)/);
});

test("patching twice changes nothing, and a changed library is refused", () => {
  assert.equal(patchPublisher(installed), installed);
  const unpatched = installed.replace("private fun stopEncoders()", "private fun gone()");
  assert.throws(() => patchPublisher(unpatched.replace("override fun onAuthError()", "override fun onAuthFailed()")), /isn't found exactly once/);
});
