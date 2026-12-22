// The app's languages (T38). Words are written in English in the code and looked up in each
// language's catalog by that English text; anything a catalog doesn't have yet shows in
// English, so a part-done translation never leaves a blank. Dates use the catalog's own month
// and weekday names, because Android's JavaScript engine has no Zambian locales.
// See docs/tasks/T38-app-languages.md.
import bemba from "./catalogs/bemba.js";
import chewa from "./catalogs/chewa.js";
import kaonde from "./catalogs/kaonde.js";
import lozi from "./catalogs/lozi.js";
import lunda from "./catalogs/lunda.js";
import luvale from "./catalogs/luvale.js";
import nyanja from "./catalogs/nyanja.js";
import tonga from "./catalogs/tonga.js";
import tumbuka from "./catalogs/tumbuka.js";

export const LANGUAGE_KEY = "upcz.language";
export const DEFAULT_LANGUAGE = "en";

// In the order the church asked for: English, Tumbuka, Chewa and Nyanja first, then the rest.
export const LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "tumbuka", name: "Tumbuka", native: "Chitumbuka" },
  { code: "chewa", name: "Chewa", native: "Chichewa" },
  { code: "nyanja", name: "Nyanja", native: "Chinyanja" },
  { code: "bemba", name: "Bemba", native: "Ichibemba" },
  { code: "tonga", name: "Tonga", native: "Chitonga" },
  { code: "lozi", name: "Lozi", native: "Silozi" },
  { code: "kaonde", name: "Kaonde", native: "Kikaonde" },
  { code: "lunda", name: "Lunda", native: "Chilunda" },
  { code: "luvale", name: "Luvale", native: "Luvale" },
];

const ENGLISH = {
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  strings: {},
};

export const CATALOGS = { en: ENGLISH, tumbuka, chewa, nyanja, bemba, tonga, lozi, kaonde, lunda, luvale };

let current = DEFAULT_LANGUAGE;

export function isLanguage(code) {
  return typeof code === "string" && Object.hasOwn(CATALOGS, code);
}

export function setLanguage(code) {
  current = isLanguage(code) ? code : DEFAULT_LANGUAGE;
  return current;
}

export function getLanguage() {
  return current;
}

export function languageInfo(code = current) {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

// "{name}" and the like, filled from vars; a missing value leaves nothing behind.
export function fill(text, vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(vars, key) ? String(vars[key] ?? "") : whole));
}

export function translate(code, text, vars) {
  const strings = CATALOGS[code]?.strings;
  const found = strings && Object.hasOwn(strings, text) && strings[text] ? strings[text] : text;
  return fill(found, vars);
}

/** Marks English text kept in a list, so the word list finds it; it is translated where shown. */
export const msg = (text) => text;

/** The text in the app's current language, English if it isn't translated yet. */
export function t(text, vars) {
  return translate(current, text, vars);
}

/** One of two English forms by count, as in tn(n, '1 hour ago', '{count} hours ago'). */
export function tn(count, one, other, vars) {
  return t(count === 1 ? one : other, { count, ...vars });
}

function names(code) {
  const cat = CATALOGS[code] ?? ENGLISH;
  const ok = (list, n) => Array.isArray(list) && list.length === n && list.every((x) => typeof x === "string" && x);
  return {
    months: ok(cat.months, 12) ? cat.months : ENGLISH.months,
    weekdays: ok(cat.weekdays, 7) ? cat.weekdays : ENGLISH.weekdays,
  };
}

function asDate(value) {
  if (value instanceof Date) return value;
  // A plain "2026-12-19" is a day, read at noon so no time zone moves it.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00`);
  return new Date(value);
}

/**
 * A date in words. Styles:
 *   weekday   "Saturday"
 *   dayMonth  "Saturday 19 December"
 *   full      "Saturday 19 December 2026"
 *   long      "19 December 2026"
 *   short     "19 Dec"
 *   monthYear "December 2026"
 *   dateTime  "19 December 2026 at 14:05"
 */
export function formatDate(value, style = "long", code = current) {
  const d = asDate(value);
  if (Number.isNaN(d.getTime())) return "";
  const { months, weekdays } = names(code);
  const day = d.getDate();
  const month = months[d.getMonth()];
  const weekday = weekdays[d.getDay()];
  const year = d.getFullYear();
  switch (style) {
    case "weekday":
      return weekday;
    case "dayMonth":
      return `${weekday} ${day} ${month}`;
    case "full":
      return `${weekday} ${day} ${month} ${year}`;
    case "short":
      return `${day} ${month.slice(0, 3)}`;
    case "monthYear":
      return `${month} ${year}`;
    case "dateTime": {
      const pad = (n) => String(n).padStart(2, "0");
      return translate(code, "{date} at {time}", { date: `${day} ${month} ${year}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` });
    }
    default:
      return `${day} ${month} ${year}`;
  }
}

const ENGLISH_NARROW = ["S", "M", "T", "W", "T", "F", "S"];

/** A weekday's short name for a calendar's head, from its index (0 is Sunday). */
export function weekdayShort(index, code = current) {
  const i = ((index % 7) + 7) % 7;
  if (code === DEFAULT_LANGUAGE || !isLanguage(code)) return ENGLISH_NARROW[i];
  const own = CATALOGS[code].weekdaysShort;
  if (Array.isArray(own) && own.length === 7 && own[i]) return own[i];
  return names(code).weekdays[i].slice(0, 3);
}

/** A month's short name, "Dec", from its index (0 to 11). */
export function shortMonth(index, code = current) {
  return names(code).months[((index % 12) + 12) % 12].slice(0, 3);
}

/** How much of a catalog is translated, from 0 to 1, against the app's English keys. */
export function coverage(code, keys) {
  if (code === DEFAULT_LANGUAGE) return 1;
  const strings = CATALOGS[code]?.strings ?? {};
  if (!keys?.length) return 0;
  const done = keys.filter((k) => Object.hasOwn(strings, k) && strings[k]).length;
  return done / keys.length;
}

/** Languages ready to show in the app picker (unfinished catalogs stay hidden until translated). */
export function readyLanguages(keys, minCoverage = 0.9) {
  return LANGUAGES.filter((lang) => coverage(lang.code, keys) >= minCoverage);
}

