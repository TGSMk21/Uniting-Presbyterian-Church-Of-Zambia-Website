import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HYMN_GREETING_KEY,
  HYMN_STATEMENTS,
  collectionForLanguage,
  createHomeGreetingSession,
  pickHymnGreeting,
} from "../src/lib/hymnGreeting.js";

function memoryStorage() {
  const store = {};
  return { store, getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
}

function loadBundled(collection) {
  const path = new URL(`../src/data/hymns/${collection}.json`, import.meta.url);
  return JSON.parse(readFileSync(path, "utf8"));
}

test("every hymn statement is brief, follows house style, and points to a real bundled hymn", () => {
  for (const [collection, list] of Object.entries(HYMN_STATEMENTS)) {
    assert.ok(list.length >= 20, `${collection} should have a rich pool`);
    const bundled = loadBundled(collection);
    const numbers = new Set(bundled.map((h) => h.number));
    const seenTexts = new Set();
    for (const item of list) {
      assert.ok(numbers.has(item.number), `${collection} #${item.number} must exist in bundled hymns`);
      assert.ok(item.text.length >= 16 && item.text.length <= 70, `bad length (${item.text.length}): ${item.text}`);
      assert.ok(!/[—–!]/.test(item.text), `disallowed punctuation: ${item.text}`);
      assert.ok(!/[,;:]$/.test(item.text), `trailing clause punctuation: ${item.text}`);
      assert.ok(!seenTexts.has(item.text), `duplicate text in ${collection}: ${item.text}`);
      seenTexts.add(item.text);
    }
  }
});

test("language codes map to the right bundled hymnbook", () => {
  assert.equal(collectionForLanguage("en"), "english");
  assert.equal(collectionForLanguage("tumbuka"), "tumbuka");
  assert.equal(collectionForLanguage("chewa"), "chewa");
  assert.equal(collectionForLanguage("nyanja"), "chewa");
  assert.equal(collectionForLanguage("bemba"), "english");
  assert.equal(collectionForLanguage(undefined), "english");
});

test("pickHymnGreeting never repeats the same statement twice in a row and handles blocked storage", () => {
  const storage = memoryStorage();
  let last = null;
  for (let i = 0; i < 60; i += 1) {
    const pick = pickHymnGreeting("en", storage, () => 0.25);
    assert.equal(pick.collection, "english");
    assert.notEqual(pick.text, last);
    last = pick.text;
  }
  assert.ok(storage.store[HYMN_GREETING_KEY]);

  const throwing = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
  };
  const fallback = pickHymnGreeting("tumbuka", throwing, () => 0);
  assert.equal(fallback.collection, "tumbuka");
  assert.equal(fallback.number, HYMN_STATEMENTS.tumbuka[0].number);
});

test("home greeting session shows the usual greeting on cold launch and hymn statements on every return", () => {
  const session = createHomeGreetingSession();
  // First focus right after opening the app: usual greeting.
  assert.equal(session.onFocus(), "greeting");
  // StrictMode cleanup while still focused on Home does not switch to a hymn statement.
  session.onBlur(true);
  assert.equal(session.onFocus(), "greeting");

  // Navigating away from Home and coming back switches to a hymn statement each time.
  session.onBlur(false);
  assert.equal(session.onFocus(), "hymn");
  session.onBlur(false);
  assert.equal(session.onFocus(), "hymn");

  // Reopening the app starts a fresh session with the usual greeting again.
  const reopened = createHomeGreetingSession();
  assert.equal(reopened.onFocus(), "greeting");
});
