// Small saved settings (name, branch, theme, favourites...). The phone's own store is
// wired in src/platform/prefs.ts; everything here takes a prefs object so it can be tested.
import { THEME_KEY } from "./theme.js";

export const KEYS = {
  theme: THEME_KEY,
  profile: "upcz.profile",
  seenOpening: "upcz.opening",
  firstRunDone: "upcz.firstrun",
  branches: "upcz.branches",
  reduceMotion: "upcz.reduceMotion",
  greeting: "upcz.greeting",
  language: "upcz.language",
};

export function memoryPrefs(initial = {}) {
  const store = { ...initial };
  return {
    store,
    get: (key) => Promise.resolve(Object.hasOwn(store, key) ? store[key] : null),
    set: (key, value) => {
      store[key] = value;
      return Promise.resolve();
    },
    remove: (key) => {
      delete store[key];
      return Promise.resolve();
    },
    keys: () => Promise.resolve(Object.keys(store)),
  };
}

export async function readJSON(prefs, key, fallback) {
  try {
    const raw = await prefs.get(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export async function writeJSON(prefs, key, value) {
  await prefs.set(key, JSON.stringify(value));
}

export async function readFlag(prefs, key) {
  try {
    return (await prefs.get(key)) === "true";
  } catch {
    return false;
  }
}

export async function writeFlag(prefs, key, value) {
  await prefs.set(key, value ? "true" : "false");
}

export async function removeKey(prefs, key) {
  await prefs.remove(key);
}
