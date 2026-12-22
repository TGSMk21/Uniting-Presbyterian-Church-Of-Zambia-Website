// The app's languages (T38): lookups fall back to English, dates use each language's own names,
// and every catalog matches the app's word list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  CATALOGS, coverage, DEFAULT_LANGUAGE, fill, formatDate, getLanguage, isLanguage, LANGUAGES, languageInfo,
  readyLanguages, setLanguage, shortMonth, t, tn, translate, weekdayShort,
} from "../src/lib/i18n/index.js";
import { APP_KEYS } from "../src/lib/i18n/keys.js";
import { eventLabel } from "../src/lib/events.js";
import { timeAgo } from "../src/lib/home.js";
import { pickGreetingSync } from "../src/lib/greeting.js";
import { findKeys, keysModule } from "../scripts/i18n.mjs";

const SRC = new URL("../src", import.meta.url).pathname;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "catalogs" ? [] : files(path);
    return /\.(tsx?|jsx?|mjs)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function inLanguage(code, fn) {
  const before = getLanguage();
  setLanguage(code);
  try {
    return fn();
  } finally {
    setLanguage(before);
  }
}

test("the languages come in the order the church asked for", () => {
  assert.deepEqual(LANGUAGES.slice(0, 4).map((l) => l.name), ["English", "Tumbuka", "Chewa", "Nyanja"]);
  assert.deepEqual(LANGUAGES.slice(4).map((l) => l.name), ["Bemba", "Tonga", "Lozi", "Kaonde", "Lunda", "Luvale"]);
  for (const lang of LANGUAGES) assert.ok(CATALOGS[lang.code], `${lang.code} has a catalog`);
});

test("an unknown or missing language means English", () => {
  assert.equal(setLanguage("klingon"), DEFAULT_LANGUAGE);
  assert.equal(setLanguage(null), DEFAULT_LANGUAGE);
  assert.equal(isLanguage("chewa"), true);
  assert.equal(isLanguage("toString"), false);
  assert.equal(languageInfo("nope").code, "en");
});

test("words fall back to English and fill their gaps", () => {
  assert.equal(translate("chewa", "Today"), "Lero");
  assert.equal(translate("bemba", "Today"), "Lelo");
  assert.equal(translate("tonga", "Today"), "Sunu");
  assert.equal(translate("lozi", "Today"), "Kacenu");
  assert.equal(translate("kaonde", "Today"), "Today");
  assert.equal(translate("chewa", "A text no catalog has"), "A text no catalog has");
  assert.equal(translate("chewa", "Start with {branch}", { branch: "Kabwata" }), "Yambani ndi Kabwata");
  assert.equal(fill("Hello {name}, {missing}", { name: "Mary" }), "Hello Mary, {missing}");
  inLanguage("tumbuka", () => assert.equal(t("Give"), "Perekani"));
  assert.equal(t("Give"), "Give");
});

test("tn picks the English form by count, then translates it", () => {
  assert.equal(tn(1, "1 hour ago", "{count} hours ago"), "1 hour ago");
  assert.equal(tn(3, "1 hour ago", "{count} hours ago"), "3 hours ago");
  inLanguage("chewa", () => assert.equal(tn(3, "1 hour ago", "{count} hours ago"), "maola 3 apitawo"));
});

test("English dates read as they always did", () => {
  const d = new Date(2026, 11, 19, 14, 5);
  const gb = (opts) => d.toLocaleDateString("en-GB", opts).replace(",", "");
  assert.equal(formatDate(d, "dayMonth", "en"), gb({ weekday: "long", day: "numeric", month: "long" }));
  assert.equal(formatDate(d, "full", "en"), gb({ weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  assert.equal(formatDate(d, "long", "en"), "19 December 2026");
  assert.equal(formatDate(d, "short", "en"), "19 Dec");
  assert.equal(formatDate(d, "monthYear", "en"), "December 2026");
  assert.equal(formatDate(d, "weekday", "en"), "Saturday");
  assert.equal(formatDate(d, "dateTime", "en"), "19 December 2026 at 14:05");
  assert.equal(formatDate("2026-12-19", "long", "en"), "19 December 2026");
  assert.equal(formatDate("not a date", "long", "en"), "");
});

test("dates use each language's own month and weekday names", () => {
  assert.equal(formatDate("2026-12-19", "dayMonth", "chewa"), "Loweruka 19 Disembala");
  assert.equal(formatDate("2026-03-01", "dayMonth", "nyanja"), "Lamulungu 1 Machi");
  assert.equal(formatDate("2026-12-18", "weekday", "tumbuka"), "Chinkhondi");
  assert.equal(formatDate("2026-12-19", "dayMonth", "bemba"), "Pachibelushi 19 Disemba");
  assert.equal(formatDate("2026-12-19", "dayMonth", "tonga"), "Mujibelo 19 Disembala");
  assert.equal(formatDate("2026-12-19", "dayMonth", "lozi"), "La Pelekelo 19 Disemba");
  assert.equal(formatDate("2026-12-19 14:05".replace(" ", "T"), "dateTime", "chewa"), "19 Disembala 2026 nthawi ya 14:05");
  assert.equal(shortMonth(11, "chewa"), "Dis");
  assert.equal(weekdayShort(1, "en"), "M");
  assert.equal(weekdayShort(1, "chewa"), "Lol");
  // A language without its own names yet shows English ones.
  assert.equal(formatDate("2026-12-19", "dayMonth", "kaonde"), "Saturday 19 December");
  assert.equal(weekdayShort(0, "kaonde"), "Sun");
});

test("app helpers speak the current language", () => {
  inLanguage("chewa", () => {
    assert.equal(eventLabel({ date: "2026-12-20" }, "2026-12-19"), "Mawa");
    assert.equal(eventLabel({ date: "2026-12-24" }, "2026-12-19"), "Lachinayi 24 Disembala");
    assert.equal(timeAgo(0, 5 * 60_000), "mphindi 5 zapitazo");
  });
  assert.equal(eventLabel({ date: "2026-12-20" }, "2026-12-19"), "Tomorrow");
});

test("the greeting is wholly in the chosen language", () => {
  const storage = { getItem: () => null, setItem: () => {} };
  const morning = new Date(2026, 5, 10, 9, 0);
  const chewa = pickGreetingSync(morning, "Mary", storage, () => 0.1, "chewa");
  assert.equal(chewa.salutation, "Mwadzuka bwanji, Mary.");
  assert.equal(chewa.gloss, "");
  const tumbuka = pickGreetingSync(morning, "Mary", storage, () => 0.1, "tumbuka");
  assert.equal(tumbuka.salutation, "Mwawuka uli, Mary?");
  const christmas = pickGreetingSync(new Date(2026, 11, 25, 9, 0), "Mary", storage, () => 0.9, "nyanja");
  assert.equal(christmas.salutation, "Khrisimasi yabwino, Mary.");
});

test("the word list is up to date with the app", () => {
  const keys = findKeys(files(SRC).map((f) => readFileSync(f, "utf8")));
  assert.deepEqual(APP_KEYS, keys, "run: node scripts/i18n.mjs");
  assert.equal(readFileSync(join(SRC, "lib/i18n/keys.js"), "utf8"), keysModule(keys));
});

test("every catalog only has words the app uses, with the same blanks to fill", () => {
  const known = new Set(APP_KEYS);
  for (const [code, catalog] of Object.entries(CATALOGS)) {
    for (const [key, value] of Object.entries(catalog.strings ?? {})) {
      assert.ok(known.has(key), `${code} has a word the app doesn't use: ${key}`);
      assert.equal(typeof value, "string", `${code}: ${key}`);
      assert.ok(value.trim(), `${code} leaves ${key} empty`);
      assert.deepEqual(placeholders(value), placeholders(key), `${code}: ${key} has different blanks`);
    }
  }
});

test("month and weekday names are complete or left to English", () => {
  for (const [code, catalog] of Object.entries(CATALOGS)) {
    for (const [field, n] of [["months", 12], ["weekdays", 7], ["weekdaysShort", 7]]) {
      const list = catalog[field];
      if (list === undefined || list.length === 0) continue;
      assert.equal(list.length, n, `${code}.${field}`);
      assert.ok(list.every((x) => typeof x === "string" && x.trim()), `${code}.${field}`);
    }
    const short = catalog.weekdaysShort ?? [];
    assert.equal(new Set(short).size, short.length, `${code}: each short weekday is different`);
  }
});

test("Tumbuka, Chewa, Nyanja, Bemba, Tonga and Lozi cover the whole app; unfinished languages stay hidden", () => {
  for (const code of ["tumbuka", "chewa", "nyanja", "bemba", "tonga", "lozi"]) {
    assert.equal(coverage(code, APP_KEYS), 1, code);
  }
  for (const code of ["kaonde", "lunda", "luvale"]) assert.equal(coverage(code, APP_KEYS), 0, code);
  assert.equal(coverage("en", APP_KEYS), 1);
  assert.deepEqual(
    readyLanguages(APP_KEYS).map((l) => l.code),
    ["en", "tumbuka", "chewa", "nyanja", "bemba", "tonga", "lozi"],
  );
});
