// The Go live screen's words and rules (T31).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CAMERAS,
  TITLE_MAX,
  WHO_CAN_WATCH,
  dataWarning,
  destinationChoices,
  endedSummary,
  gigabytesPerHour,
  liveMark,
  livePaths,
  liveProblem,
  liveStatusWords,
  qualityChoices,
  serviceTitle,
  startedWords,
  titleProblem,
  whoCanWatchDetail,
  youtubeWords,
} from "../src/lib/goLive.js";
import { liveStep, readyState } from "../src/lib/live.js";

const NO_DASHES = /[\u2013\u2014!]/;

test("the title starts as today's service, in Zambia's time", () => {
  assert.equal(serviceTitle(new Date("2026-12-20T07:00:00Z")), "Sunday service, 20 December");
  // 23:30 in London is already Monday in Lusaka.
  assert.equal(serviceTitle(new Date("2026-12-20T22:30:00Z")), "Monday service, 21 December");
});

test("titles are checked as the server checks them", () => {
  assert.equal(titleProblem("Sunday service"), null);
  assert.equal(titleProblem("   "), "Please give the service a title.");
  assert.equal(titleProblem(undefined), "Please give the service a title.");
  assert.equal(titleProblem("a".repeat(TITLE_MAX)), null);
  assert.match(titleProblem("a".repeat(TITLE_MAX + 1)), /100 characters/);
  assert.match(titleProblem("Service <live>"), /< or >/);
  // Extra spaces are tidied, not counted.
  assert.equal(titleProblem(`${"a".repeat(50)}      ${"b".repeat(49)}`), null);
});

test("who can watch, the camera and quality are plain choices; public comes first", () => {
  assert.deepEqual(WHO_CAN_WATCH.map((w) => w.key), ["public", "unlisted"]);
  assert.deepEqual(CAMERAS.map((c) => c.key), ["back", "front"]);
  assert.deepEqual(qualityChoices().map((q) => q.key), ["standard", "clear"]);
  for (const words of [...WHO_CAN_WATCH, ...CAMERAS, ...qualityChoices()].flatMap((o) => [o.label, o.detail ?? ""])) {
    assert.doesNotMatch(words, NO_DASHES);
  }
  for (const dest of ["youtube", "facebook", "both"]) {
    for (const priv of ["public", "unlisted"]) {
      const detail = whoCanWatchDetail(priv, dest);
      assert.ok(detail.length > 10);
      assert.doesNotMatch(detail, NO_DASHES);
    }
  }
});

test("destination choices reflect YouTube, Facebook and the relay server", () => {
  const allReady = destinationChoices({
    set_up: true, connected: true, channel_title: "UPCZ Alpha",
    facebook: { set_up: true, connected: true, page_name: "UPCZ Alpha Page" },
    relay: { set_up: true },
  });
  assert.deepEqual(allReady.options.map((o) => o.key), ["youtube", "facebook", "both"]);
  assert.equal(allReady.defaultKey, "both");
  assert.equal(allReady.note, null);
  assert.match(allReady.footer("both"), /UPCZ Alpha/);
  assert.match(allReady.footer("both"), /UPCZ Alpha Page/);

  const noRelay = destinationChoices({
    set_up: true, connected: true, channel_title: "UPCZ Alpha",
    facebook: { set_up: true, connected: true, page_name: "UPCZ Alpha Page" },
    relay: { set_up: false },
  });
  assert.deepEqual(noRelay.options.map((o) => o.key), ["youtube", "facebook"]);
  assert.equal(noRelay.defaultKey, "youtube");
  assert.match(noRelay.note, /relay server/);
  assert.doesNotMatch(noRelay.note, NO_DASHES);

  const fbOnly = destinationChoices({
    set_up: true, connected: false,
    facebook: { set_up: true, connected: true, page_name: "UPCZ Alpha Page" },
    relay: { set_up: false },
  });
  assert.deepEqual(fbOnly.options.map((o) => o.key), ["facebook"]);
  assert.equal(fbOnly.defaultKey, "facebook");
  assert.equal(fbOnly.ready, true);
  assert.match(fbOnly.footer("facebook"), /UPCZ Alpha Page/);

  const none = destinationChoices({
    set_up: false, connected: false,
    facebook: { set_up: false, connected: false },
    relay: { set_up: false },
  });
  assert.equal(none.ready, false);
});

test("data use matches the design: about 0.5 GB an hour for Standard, 1.2 GB for Clear", () => {
  assert.equal(gigabytesPerHour("standard"), 0.5);
  assert.equal(gigabytesPerHour("clear"), 1.2);
  assert.match(qualityChoices()[1].detail, /1\.2 GB an hour/);
  const design = readFileSync(new URL("../../docs/design/STAFF-APP.md", import.meta.url), "utf8");
  assert.match(design, /1\.2 GB/);
});

test("the data warning shows only on mobile data", () => {
  assert.equal(dataWarning({ type: "WIFI" }, "clear"), null);
  assert.equal(dataWarning(undefined, "clear"), null);
  const words = dataWarning({ type: "CELLULAR" }, "standard");
  assert.match(words, /mobile data/);
  assert.match(words, /0\.5 GB an hour/);
  assert.doesNotMatch(words, NO_DASHES);
});

test("the server's addresses name the branch and the broadcast", () => {
  assert.equal(livePaths.status("lusaka-central"), "/staff/lusaka-central/live/");
  assert.equal(livePaths.start("lusaka-central"), "/staff/lusaka-central/live/start/");
  assert.equal(livePaths.detail("lusaka-central", 7), "/staff/lusaka-central/live/7/");
  assert.equal(livePaths.resume("lusaka-central", "7"), "/staff/lusaka-central/live/7/resume/");
  assert.equal(livePaths.end("a b", 7), "/staff/a%20b/live/7/end/");
});

test("the server's reasons reach the person in plain words", () => {
  assert.equal(liveProblem(0, null).code, "offline");
  assert.match(liveProblem(0, null).message, /offline/);
  assert.equal(liveProblem(401, null).code, "signed_out");
  assert.deepEqual(liveProblem(400, { title: ["Please give the service a title."] }), {
    message: "Please give the service a title.", code: "invalid",
  });
  assert.equal(liveProblem(403, {}).code, "not_allowed");
  assert.match(liveProblem(403, {}).message, /minister/);
  const busy = liveProblem(409, { detail: "This branch is already live.", code: "already_live" });
  assert.deepEqual(busy, { message: "This branch is already live.", code: "already_live" });
  assert.equal(liveProblem(502, null).code, "server");
  assert.doesNotMatch(liveProblem(502, null).message, NO_DASHES);
});

test("a running service says who started it, and when in Zambia", () => {
  const at = "2026-12-20T07:04:00Z";
  assert.equal(startedWords({ started_at: at, started_by: "Grace Banda", yours: false }), "Started by Grace Banda at 09:04");
  assert.equal(startedWords({ started_at: at, started_by: "Grace Banda", yours: true }), "Started by you at 09:04");
  assert.equal(startedWords({ started_at: "", started_by: "", yours: false }), "Started by someone");
  assert.equal(startedWords(null), "");
});

test("what YouTube and Facebook show is told plainly", () => {
  assert.equal(youtubeWords(null), "");
  assert.match(youtubeWords({ stage: "waiting" }), /getting ready/);
  assert.match(youtubeWords({ stage: "live", health: "good" }), /On YouTube now/);
  assert.match(youtubeWords({ stage: "live", health: "bad" }), /weak/);
  assert.match(youtubeWords({ stage: "live", health: "noData" }), /isn't receiving/);
  assert.match(youtubeWords({ stage: "ended" }), /ended/);

  assert.equal(liveStatusWords(null, { stage: "live" }), "On Facebook now.");
  assert.match(liveStatusWords(null, { stage: "waiting" }), /Facebook is getting ready/);
  assert.equal(liveStatusWords({ stage: "live", health: "good" }, { stage: "live" }), "On YouTube and Facebook now.");
  assert.match(liveStatusWords({ stage: "live", health: "good" }, { stage: "waiting" }), /Facebook is still getting ready/);
  assert.match(liveStatusWords({ stage: "ended" }, { stage: "ended" }), /YouTube and Facebook say this service has ended/);

  for (const dest of ["youtube", "facebook", "both"]) {
    for (const err of [null, "didn't hear"]) {
      const s = endedSummary({ destination: dest }, err);
      assert.ok(s.length > 10);
      assert.doesNotMatch(s, NO_DASHES);
    }
  }
});

test("the red Live mark shows only while live, with the time", () => {
  let { state } = liveStep(readyState(), "start", 0);
  assert.equal(liveMark(state, 0), "");
  state = liveStep(state, "connected", 1000).state;
  assert.equal(liveMark(state, 62_000), "LIVE 1:01");
  state = liveStep(state, "dropped", 70_000).state;
  assert.equal(liveMark(state, 71_000), "");
});

test("the Go live screen and the proof share one camera screen", () => {
  const screen = readFileSync(new URL("../src/app/staff/live.tsx", import.meta.url), "utf8");
  const proof = readFileSync(new URL("../src/app/live-proof.tsx", import.meta.url), "utf8");
  const stage = readFileSync(new URL("../src/ui/LiveStage.tsx", import.meta.url), "utf8");
  assert.match(screen, /<LiveStage/);
  assert.match(proof, /<LiveStage/);
  // Sideways before the camera starts, the screen kept on, and End asks once more.
  assert.match(stage, /sideways\(\)/);
  assert.match(stage, /useKeepAwake\(/);
  assert.match(stage, /Tap again to end/);
  // Leaving goes back upright.
  assert.match(stage, /upright\(\)/);
});

test("the stream key is never kept: the address lives only in the camera screen's memory", () => {
  for (const file of ["../src/app/staff/live.tsx", "../src/ui/LiveStage.tsx"]) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(text, /secureStore|AsyncStorage|setItem|console\.log/);
  }
});
