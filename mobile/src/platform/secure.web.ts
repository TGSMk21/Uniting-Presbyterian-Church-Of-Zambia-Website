// The web preview has no secure storage: keep the staff session in this tab only.
const memory = new Map<string, string>();

function session(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export const secureStore = {
  get: async (key: string) => session()?.getItem(key) ?? memory.get(key) ?? null,
  set: async (key: string, value: string) => {
    memory.set(key, value);
    session()?.setItem(key, value);
  },
  remove: async (key: string) => {
    memory.delete(key);
    session()?.removeItem(key);
  },
};
