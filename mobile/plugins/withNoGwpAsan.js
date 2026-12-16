// Android 14 samples every app's memory with GWP-ASan. When it records a stack trace for a
// freed block it walks frame pointers, and on Hermes' own fiber stacks that walk runs off the
// end and kills the app (seen on the test emulator: SIGSEGV in android_unsafe_frame_pointer_chase
// from gwp_asan deallocate, a few seconds after a cold start). It strikes at random, so it is
// switched off for this app. It is a debugging aid only; turning it off changes nothing else.
const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withNoGwpAsan(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$["android:gwpAsanMode"] = "never";
    return cfg;
  });
};
