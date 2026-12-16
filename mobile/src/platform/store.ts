// The app's one shared cache-first store (src/lib/store.js) and where it saves.
import { API_BASE, fetchJSON } from "../lib/api.js";
import { createStore } from "../lib/store.js";
import { defaultBlobs } from "./blobs";

export const appBlobs = defaultBlobs();
export const appStore = createStore({ blobs: appBlobs, fetcher: fetchJSON, apiBase: API_BASE });
