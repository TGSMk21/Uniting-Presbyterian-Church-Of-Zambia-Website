// Saved copies of pages on the phone: one small JSON file each, in the app's own folder.
import { Directory, File, Paths } from "expo-file-system";
import { checkKey } from "../lib/blobStore.js";

const folder = () => new Directory(Paths.document, "cache");

export function defaultBlobs() {
  return {
    get: async (key: string) => {
      try {
        const file = new File(folder(), `${checkKey(key)}.json`);
        if (!file.exists) return null;
        return JSON.parse(await file.text());
      } catch {
        return null; // Missing or unreadable.
      }
    },
    set: async (key: string, value: unknown) => {
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const file = new File(dir, `${checkKey(key)}.json`);
      if (!file.exists) file.create({ intermediates: true });
      await file.write(JSON.stringify(value));
    },
    clear: async () => {
      try {
        const dir = folder();
        if (dir.exists) dir.delete();
      } catch {
        // Nothing saved yet.
      }
    },
  };
}
