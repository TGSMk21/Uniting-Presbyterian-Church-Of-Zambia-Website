// "Delete everything on this phone": the person's name, branch, favourites, gifts waiting,
// saved pages and reminders go; plain preferences (theme, reduce motion, language) stay.
export const KEEP_KEYS = ["upcz.theme", "upcz.reduceMotion", "upcz.textSize", "upcz.opening", "upcz.language"];

export function keysToRemove(allKeys) {
  return (allKeys ?? []).filter(
    (key) => typeof key === "string"
      && key.startsWith("upcz.")
      && !key.startsWith("upcz.c.")
      && !KEEP_KEYS.includes(key),
  );
}

export async function wipeLocalData({ prefs, blobs, store, cancelAllReminders }) {
  const allKeys = await Promise.resolve(prefs?.keys?.()).catch(() => []);
  for (const key of keysToRemove(allKeys)) {
    await Promise.resolve(prefs?.remove?.(key)).catch(() => {});
  }
  await Promise.resolve(blobs?.clear?.()).catch(() => {});
  store?.reset?.();
  await Promise.resolve(cancelAllReminders?.()).catch(() => {});
}
