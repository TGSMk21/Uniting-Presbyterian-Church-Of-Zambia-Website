// Going live: quality choices and staying live when the signal drops (T30).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  DEFAULT_QUALITY,
  KEEP_TRYING_MS,
  QUALITIES,
  clock,
  connectionWords,
  eventFromLibrary,
  liveStep,
  quality,
  readyState,
} from "../src/lib/live.js";

// Runs events through liveStep: [event, at ms] pairs. Returns the last state and every action.
function run(steps, state = readyState()) {
  const actions = [];
  for (const [event, at] of steps) {
    const out = liveStep(state, event, at);
    state = out.state;
    actions.push(out.action);
  }
  return { state, actions };
}

test("start connects, and a connection is live from that moment", () => {
  const { state, actions } = run([["start", 0], ["connected", 1500]]);
  assert.deepEqual(actions, ["connect", null]);
  assert.equal(state.phase, "live");
  assert.equal(state.liveSince, 1500);
});

test("a dropped signal is tried again at 2, 3, then every 5 seconds", () => {
  const { state, actions } = run([
    ["start", 0], ["connected", 1000],
    ["dropped", 10_000], ["retry", 12_000],
    ["dropped", 12_500], ["retry", 15_500],
    ["dropped", 16_000], ["retry", 21_000],
    ["dropped", 21_500],
  ]);
  assert.deepEqual(actions.filter((a) => a && typeof a === "object").map((a) => a.wait), [2000, 3000, 5000, 5000]);
  assert.deepEqual(actions.filter((a) => a === "connect").length, 4);
  assert.equal(state.phase, "reconnecting");
  // The two minutes count from the first drop, not the latest.
  assert.equal(state.droppedAt, 10_000);
});

test("coming back keeps the stream's start time and clears the drop", () => {
  const { state } = run([["start", 0], ["connected", 1000], ["dropped", 60_000], ["retry", 62_000], ["connected", 63_000]]);
  assert.equal(state.phase, "live");
  assert.equal(state.liveSince, 1000);
  assert.equal(state.droppedAt, null);
  assert.equal(state.tries, 0);
});

test("after two minutes without a signal, it stops and says so", () => {
  const steps = [["start", 0], ["connected", 1000], ["dropped", 10_000]];
  let at = 10_000;
  while (at < 10_000 + KEEP_TRYING_MS) {
    at += 5000;
    steps.push(["retry", at], ["dropped", at + 100]);
  }
  const { state, actions } = run(steps);
  assert.equal(state.phase, "lost");
  assert.equal(actions.at(-1), "stop");
  assert.match(connectionWords(state, at), /lost for two minutes/);
});

test("the last wait never runs past the two minutes", () => {
  const state = { ...readyState(), phase: "reconnecting", droppedAt: 0, tries: 5, waiting: false };
  const { action } = liveStep(state, "dropped", KEEP_TRYING_MS - 1200);
  assert.deepEqual(action, { wait: 1200 });
});

test("a drop reported twice schedules one try", () => {
  const { actions } = run([["start", 0], ["connected", 1000], ["dropped", 5000], ["dropped", 5001]]);
  assert.deepEqual(actions, ["connect", null, { wait: 2000 }, null]);
});

test("a first connection that fails is tried again too", () => {
  const { state, actions } = run([["start", 0], ["dropped", 3000]]);
  assert.equal(state.phase, "reconnecting");
  assert.deepEqual(actions[1], { wait: 2000 });
  assert.equal(state.liveSince, null);
});

test("End stops at any point, and nothing afterwards restarts it", () => {
  const { state, actions } = run([["start", 0], ["connected", 1000], ["dropped", 2000], ["end", 2500], ["retry", 4000], ["dropped", 4100], ["connected", 4200]]);
  assert.equal(state.phase, "ended");
  assert.deepEqual(actions.slice(3), ["stop", null, null, null]);
});

test("start does nothing while already live or trying", () => {
  const live = run([["start", 0], ["connected", 1000]]).state;
  assert.deepEqual(liveStep(live, "start", 2000), { state: live, action: null });
  const lost = { ...live, phase: "lost" };
  assert.equal(liveStep(lost, "start", 3000).action, "connect");
});

test("the library's states map to drops and connections", () => {
  assert.equal(eventFromLibrary("streaming"), "connected");
  for (const s of ["failed", "disconnected", "auth_error"]) assert.equal(eventFromLibrary(s), "dropped");
  for (const s of ["idle", "connecting", "stopped", "cameraSwitch", undefined]) assert.equal(eventFromLibrary(s), null);
});

test("qualities match the design: Standard 480p at 1 Mbit/s, Clear 720p at 2.5 Mbit/s by default", () => {
  assert.equal(DEFAULT_QUALITY, "clear");
  assert.deepEqual([QUALITIES.standard.videoHeight, QUALITIES.standard.videoBitrate], [480, 1_000_000]);
  assert.deepEqual([QUALITIES.clear.videoHeight, QUALITIES.clear.videoBitrate], [720, 2_500_000]);
  assert.equal(quality("unknown"), QUALITIES.clear);
  for (const q of Object.values(QUALITIES)) assert.equal(q.videoWidth % 2, 0);
});

test("the clock and the connection words read plainly", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(245_000), "4:05");
  assert.equal(clock(3_725_000), "1:02:05");
  const live = run([["start", 0], ["connected", 1000]]).state;
  assert.equal(connectionWords(live, 61_000), "Live for 1:00");
  const dropped = run([["start", 0], ["connected", 1000], ["dropped", 10_000]]).state;
  assert.equal(connectionWords(dropped, 25_000), "The signal dropped. Trying again for 1:45 more");
  for (const phase of ["ready", "connecting", "ended"]) {
    assert.doesNotMatch(connectionWords({ ...readyState(), phase }, 0), /[\u2013\u2014!]/);
  }
});

test("every build allows the microphone, for going live, and still blocks what the app doesn't use", () => {
  const require = createRequire(import.meta.url);
  const path = require.resolve("../app.config.js");
  const blocked = (proof) => {
    delete require.cache[path];
    const before = process.env.UPCZ_STREAM_PROOF;
    if (proof) process.env.UPCZ_STREAM_PROOF = "1";
    else delete process.env.UPCZ_STREAM_PROOF;
    try {
      const { expo } = require(path);
      const picker = expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-image-picker");
      // The image picker blocks the microphone for the whole app when its microphonePermission is false.
      return picker[1].microphonePermission === false
        ? [...expo.android.blockedPermissions, "android.permission.RECORD_AUDIO"]
        : expo.android.blockedPermissions;
    } finally {
      if (before === undefined) delete process.env.UPCZ_STREAM_PROOF;
      else process.env.UPCZ_STREAM_PROOF = before;
      delete require.cache[path];
    }
  };
  for (const proof of [false, true]) {
    const list = blocked(proof);
    assert.ok(!list.includes("android.permission.RECORD_AUDIO"));
    assert.ok(list.includes("android.permission.READ_EXTERNAL_STORAGE"));
    assert.ok(list.includes("android.permission.SYSTEM_ALERT_WINDOW"));
  }
});
