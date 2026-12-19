// Two-step sign-in choices (T37). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  cleanPasskeyName, codeFailureMessage, currentWay, otherWays, passkeyProblem, readTwoStep,
  suggestedPasskeyName, twoStepInfo, twoStepSummary, waysFor,
} from "../Utilities/twoStep.mjs";

const NO_DASHES = /[\u2013\u2014]/;

test("what sign-in keeps from the password step", () => {
  const info = twoStepInfo({ methods: ["email", "passkey", "sms"], recovery_codes: true, email_hint: "m•••@example.org" });
  assert.deepEqual(info, { methods: ["email", "passkey"], recovery: true, emailHint: "m•••@example.org", sent: false });
  // An older API answer without methods still means the authenticator app.
  assert.deepEqual(twoStepInfo({}).methods, ["app"]);
  assert.equal(twoStepInfo({ methods: [] }).recovery, true);
  assert.equal(twoStepInfo({ methods: ["email"], recovery_codes: false }).recovery, false);
});

test("the cookie reads back, and rubbish reads as nothing", () => {
  const info = { ...twoStepInfo({ methods: ["passkey", "email"], recovery_codes: false, email_hint: "a•••@b.org" }), sent: true };
  assert.deepEqual(readTwoStep(JSON.stringify(info)), info);
  assert.equal(readTwoStep(""), null);
  assert.equal(readTwoStep("{not json"), null);
  assert.equal(readTwoStep(JSON.stringify({ methods: ["email"], sent: "yes" })).sent, false);
});

test("the way shown is the one asked for if it is on, else the first", () => {
  const info = twoStepInfo({ methods: ["email", "app"], recovery_codes: true });
  assert.equal(currentWay(info, undefined), "email");
  assert.equal(currentWay(info, "app"), "app");
  assert.equal(currentWay(info, "recovery"), "recovery");
  assert.equal(currentWay(info, "passkey"), "email");
  assert.deepEqual(waysFor(info), ["email", "app", "recovery"]);
  assert.deepEqual(otherWays(info, "email"), ["app", "recovery"]);
  const noCodes = twoStepInfo({ methods: ["email"], recovery_codes: false });
  assert.deepEqual(otherWays(noCodes, "email"), []);
  assert.equal(currentWay(noCodes, "recovery"), "email");
});

test("wrong codes say what to do, for each way", () => {
  assert.match(codeFailureMessage(401, "email"), /newest email/);
  assert.match(codeFailureMessage(401, "recovery"), /recovery code/);
  assert.match(codeFailureMessage(401, "app"), /newest one/);
  assert.match(codeFailureMessage(429, "email"), /15 minutes/);
  assert.match(codeFailureMessage(0, "app"), /isn.t available/);
  for (const status of [401, 429, 0]) {
    for (const way of ["email", "app", "recovery", "passkey"]) {
      const message = codeFailureMessage(status, way);
      assert.match(message, /[.?]$/);
      assert.doesNotMatch(message, NO_DASHES);
    }
  }
});

test("a passkey that wasn't used says why, in plain words", () => {
  assert.match(passkeyProblem({ name: "NotAllowedError" }), /wasn.t used/);
  assert.match(passkeyProblem({ name: "NotAllowedError" }, true), /wasn.t made/);
  assert.match(passkeyProblem({ code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" }, true), /already has a passkey/);
  assert.match(passkeyProblem({ name: "SecurityError" }), /can.t use passkeys/);
  assert.match(passkeyProblem(new Error("x")), /couldn.t be used/);
  for (const error of [{ name: "NotAllowedError" }, { name: "InvalidStateError" }, {}, null]) {
    for (const adding of [false, true]) {
      const message = passkeyProblem(error, adding);
      assert.match(message, /[.?]$/);
      assert.doesNotMatch(message, NO_DASHES);
    }
  }
});

test("a new passkey gets a sensible name", () => {
  assert.equal(suggestedPasskeyName("Mozilla/5.0 (Linux; Android 14; SM-A145F)"), "Android phone");
  assert.equal(suggestedPasskeyName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "iPhone");
  assert.equal(suggestedPasskeyName("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "Windows computer");
  assert.equal(suggestedPasskeyName("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)"), "Mac");
  assert.equal(suggestedPasskeyName(null), "Passkey");
  assert.equal(cleanPasskeyName("  Office \n laptop "), "Office laptop");
  assert.equal(cleanPasskeyName(""), "Passkey");
  assert.equal(cleanPasskeyName("x".repeat(80)).length, 60);
});

test("the overview names the way asked for first", () => {
  assert.equal(twoStepSummary(["email", "app"]), "On (code by email)");
  assert.equal(twoStepSummary(["passkey"]), "On (passkey)");
  assert.equal(twoStepSummary([]), "Off");
  assert.equal(twoStepSummary(undefined), "Off");
});
