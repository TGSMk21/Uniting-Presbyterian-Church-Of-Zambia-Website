// Bundled offline-first hymnbooks (English, Chewa, Tumbuka).
// Each collection is loaded lazily on first open so startup stays fast, and any
// edits or additions made on the church dashboard merge cleanly on top when online.
export const BUNDLED_HYMN_COUNTS = {
  english: 384,
  chewa: 384,
  tumbuka: 462,
};

const LOADERS = {
  english: () => require("./english.json"),
  chewa: () => require("./chewa.json"),
  tumbuka: () => require("./tumbuka.json"),
};

const cache = new Map();

export function bundledHymnCount(collection) {
  return BUNDLED_HYMN_COUNTS[collection] ?? 0;
}

export function bundledHymns(collection) {
  if (cache.has(collection)) return cache.get(collection);
  const load = LOADERS[collection];
  if (!load) return [];
  const data = load();
  const list = Array.isArray(data) ? data : [];
  cache.set(collection, list);
  return list;
}
