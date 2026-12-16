// The phone's store for small settings, read once at start into memory so the theme,
// the name and the greeting are ready on the first frame (no flash of the wrong theme).
import AsyncStorage from "@react-native-async-storage/async-storage";

const mirror = new Map<string, string>();

export async function hydratePrefs() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith("upcz.") && !k.startsWith("upcz.c."));
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [key, value] of pairs) if (value != null) mirror.set(key, value);
  } catch {
    // Unreadable storage: the app starts as on a new phone.
  }
}

export const prefs = {
  get: async (key: string) => mirror.get(key) ?? null,
  set: async (key: string, value: string) => {
    mirror.set(key, value);
    await AsyncStorage.setItem(key, value).catch(() => {});
  },
  remove: async (key: string) => {
    mirror.delete(key);
    await AsyncStorage.removeItem(key).catch(() => {});
  },
  keys: async () => [...mirror.keys()],
  getSync: (key: string) => mirror.get(key) ?? null,
};

// The shape greeting.js and theme.js expect (like localStorage).
export const syncStorage = {
  getItem: (key: string) => mirror.get(key) ?? null,
  setItem: (key: string, value: string) => {
    void prefs.set(key, value);
  },
};

export type Prefs = typeof prefs;
