import { test } from "node:test";
import assert from "node:assert/strict";
import { savedNoteText } from "../src/lib/notes.js";

test("nothing to say when the page is fresh or still loading normally", () => {
  assert.equal(savedNoteText(null), null);
  assert.equal(savedNoteText({ status: "ready", source: "api", error: null }), null);
  assert.equal(savedNoteText({ status: "loading", source: "none", error: null }), null);
});

test("a slow first load says the server is waking up", () => {
  assert.match(savedNoteText({ status: "loading", source: "none", error: "slow" }), /waking up/);
});

test("a saved copy says why it is showing and what to do", () => {
  const offline = savedNoteText({ status: "ready", source: "cache", error: "unreachable" });
  assert.match(offline, /saved on this phone/);
  assert.match(offline, /Check your internet connection/);
  const server = savedNoteText({ status: "ready", source: "cache", error: "server" });
  assert.match(server, /having trouble/);
  assert.doesNotMatch(server, /internet/);
});

test("nothing saved yet says so, with the next step", () => {
  assert.match(savedNoteText({ status: "ready", source: "offline", error: "unreachable" }), /nothing is saved on this phone yet.*try again/);
  assert.match(savedNoteText({ status: "ready", source: "offline", error: "server" }), /Try again in a few minutes/);
});
