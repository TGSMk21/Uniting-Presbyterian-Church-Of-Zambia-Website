import { API_BASE, fetchJSON } from "./api.js";
import { defaultBlobs } from "./blobStore.js";
import { createStore } from "./store.js";

// The app's single shared store instance and its backing blob store.
export const appBlobs = defaultBlobs();
export const appStore = createStore({ blobs: appBlobs, fetcher: fetchJSON, apiBase: API_BASE });
