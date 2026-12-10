import { Preferences } from "@capacitor/preferences";
import { isNative } from "./device.js";

// Keys kept on purpose: preferences, not personal information.
export const KEEP_KEYS = ["upcz.theme", "upcz.reduceMotion", "upcz.textSize", "upcz.opening"];

export function keysToRemove(allKeys) {
  return (allKeys ?? []).filter(
    (key) => typeof key === "string"
      && key.startsWith("upcz.")
      && !key.startsWith("upcz.c.")
      && !KEEP_KEYS.includes(key),
  );
}

function localStorageKeys(storage) {
  if (!storage) return [];
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key != null) keys.push(key);
  }
  return keys;
}

export async function defaultListKeys() {
  if (isNative()) {
    try {
      const { keys } = await Preferences.keys();
      return keys ?? [];
    } catch {
      return [];
    }
  }
  try {
    return Object.keys(globalThis.localStorage ?? {});
  } catch {
    return [];
  }
}

export async function wipeLocalData({
  prefs,
  listKeys = defaultListKeys,
  blobs,
  store,
  cancelAllReminders,
  localStorage = globalThis.localStorage,
}) {
  const allKeys = await Promise.resolve(listKeys()).catch(() => []);
  for (const key of keysToRemove(allKeys)) {
    await Promise.resolve(prefs?.remove?.(key)).catch(() => {});
  }
  // Greeting memory ("upcz.greeting") lives in localStorage on both web and native WebView.
  try {
    for (const key of keysToRemove(localStorageKeys(localStorage))) {
      localStorage.removeItem(key);
    }
  } catch {
    // Blocked or absent localStorage.
  }
  await Promise.resolve(blobs?.clear?.()).catch(() => {});
  store?.reset?.();
  await Promise.resolve(cancelAllReminders?.()).catch(() => {});
}
