// Fixes expo-live-stream 1.4.4 (the streaming library, T30) after every npm install.
//
// When the connection fails or drops, the library marks itself as not streaming but leaves
// RootEncoder's encoders and microphone running. Its own stop() then does nothing, so the
// microphone stays on after End or after leaving the screen. And trying again prepares the
// microphone a second time while the first reader is still running: Android aborts the app
// (stream proof run 4: "releaseBuffer: mUnreleased out of range" in AudioRecord.read, on the
// library's microphone thread). A phone would crash the first time its signal dropped.
//
// This edits the library's Android view so that a failed, dropped or refused connection stops
// the encoders, and so that stop, starting again, going to the background and leaving the screen
// all check RootEncoder's own state. Each edit must find its exact text, and the version must be
// the pinned one: a library update fails the install here until this patch is looked at again.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const VERSION = "1.4.4";
const MARK = "private fun stopEncoders()";

const HELPER = `  // UPCZ (mobile/scripts/patch-live-stream.mjs): a failed or dropped connection leaves
  // RootEncoder's encoders and microphone running. Stop them, so the next try doesn't put a
  // second reader on the microphone, which Android aborts.
  ${MARK} {
    val camera = rtmpCamera ?: return
    if (!camera.isStreaming) return
    isStoppingIntentionally = true
    try { camera.stopStream() } catch (e: Exception) { Log.w(TAG, "stopping the encoders failed", e) }
  }

  override fun onConnectionStarted(url: String) {`;

const EDITS = [
  ["helper", "  override fun onConnectionStarted(url: String) {", HELPER],
  [
    "connection failed",
    "  override fun onConnectionFailed(reason: String) {\n    post {\n      isStreaming = false\n",
    "  override fun onConnectionFailed(reason: String) {\n    post {\n      isStreaming = false\n      stopEncoders()\n",
  ],
  [
    "disconnected",
    "    if (isBackgrounding) return\n    post {\n      isStreaming = false\n",
    "    if (isBackgrounding) return\n    post {\n      isStreaming = false\n      stopEncoders()\n",
  ],
  [
    "refused",
    "  override fun onAuthError() {\n    post {\n      isStreaming = false\n",
    "  override fun onAuthError() {\n    post {\n      isStreaming = false\n      stopEncoders()\n",
  ],
  [
    "start again",
    "    post {\n      try {\n        val rotation = ",
    "    post {\n      try {\n        stopEncoders()\n        val rotation = ",
  ],
  [
    "stop",
    "    if (!isStreaming) return\n    Log.d(TAG, \"stop\")",
    "    if (!isStreaming) { stopEncoders(); return }\n    Log.d(TAG, \"stop\")",
  ],
  [
    "background",
    "        if (isStreaming) { camera.stopStream(); isStreaming = false }",
    "        if (isStreaming || camera.isStreaming) { camera.stopStream(); isStreaming = false }",
  ],
  [
    "leaving the screen",
    "      if (isStreaming) rtmpCamera?.stopStream()",
    "      if (isStreaming || rtmpCamera?.isStreaming == true) rtmpCamera?.stopStream()",
  ],
];

// The patched source. Already patched: unchanged. Any edit's text missing: an error.
export function patchPublisher(source) {
  if (source.includes(MARK)) return source;
  let out = source;
  for (const [name, before, after] of EDITS) {
    const at = out.indexOf(before);
    if (at < 0 || out.indexOf(before, at + 1) >= 0) {
      throw new Error(`expo-live-stream patch: the "${name}" text isn't found exactly once in PublisherView.kt`);
    }
    out = out.replace(before, after);
  }
  return out;
}

export const PUBLISHER = new URL(
  "../node_modules/expo-live-stream/android/src/main/java/expo/modules/livestream/PublisherView.kt",
  import.meta.url,
);

function main() {
  const pkg = JSON.parse(readFileSync(new URL("../node_modules/expo-live-stream/package.json", import.meta.url), "utf8"));
  if (pkg.version !== VERSION) {
    throw new Error(`expo-live-stream is ${pkg.version}, but scripts/patch-live-stream.mjs is for ${VERSION}: look at the patch again`);
  }
  const source = readFileSync(PUBLISHER, "utf8");
  const patched = patchPublisher(source);
  if (patched !== source) {
    writeFileSync(PUBLISHER, patched);
    console.log("expo-live-stream: patched PublisherView.kt (stop the encoders when the connection is gone)");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
