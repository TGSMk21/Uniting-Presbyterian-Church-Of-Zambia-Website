// Where the app's saved copies of pages live. On the phone they are files
// (src/platform/blobs.native.ts); in a browser, localStorage; in tests, memory.
const KEY_RE = /^[a-z0-9][a-z0-9.-]*$/;

export function checkKey(key) {
  if (typeof key !== "string" || !KEY_RE.test(key)) throw new Error("bad cache key");
  return key;
}

export function memoryBlobs() {
  const store = new Map();
  return {
    store,
    get: async (key) => {
      checkKey(key);
      const raw = store.get(key);
      if (raw == null) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    },
    set: async (key, value) => {
      checkKey(key);
      store.set(key, JSON.stringify(value));
    },
    clear: async () => {
      store.clear();
    },
  };
}

export function webBlobs() {
  const prefix = "upcz.c.";
  const ls = () => {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  };
  return {
    get: async (key) => {
      checkKey(key);
      try {
        const raw = ls()?.getItem(prefix + key) ?? null;
        return raw == null ? null : JSON.parse(raw);
      } catch {
        return null;
      }
    },
    set: async (key, value) => {
      checkKey(key);
      try {
        ls()?.setItem(prefix + key, JSON.stringify(value));
      } catch {
        // Blocked storage: the copy simply won't persist.
      }
    },
    clear: async () => {
      try {
        const s = ls();
        if (!s) return;
        const doomed = [];
        for (let i = 0; i < s.length; i += 1) {
          const k = s.key(i);
          if (k && k.startsWith(prefix)) doomed.push(k);
        }
        for (const k of doomed) s.removeItem(k);
      } catch {
        // Blocked storage: nothing to remove.
      }
    },
  };
}
