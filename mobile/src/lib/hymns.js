export function filterHymns(hymns, q) {
  const needle = String(q ?? "").trim().toLowerCase();
  if (!needle) return hymns;
  const matches = hymns.filter((h) =>
    h.title.toLowerCase().includes(needle) || String(h.number).includes(needle),
  );
  if (!/^\d+$/.test(needle)) return matches;
  const exact = [];
  const rest = [];
  for (const h of matches) {
    if (String(h.number) === needle) exact.push(h);
    else rest.push(h);
  }
  return [...exact, ...rest];
}

export function sortHymns(hymns) {
  return [...hymns].sort((a, b) => a.number - b.number || a.title.localeCompare(b.title));
}

// Merge server updates over bundled offline hymns by hymn number.
// Bundled hymns keep their stable id so favourites never break between offline and online,
// while any edits or newly added hymns from the church dashboard appear automatically.
export function mergeHymns(bundled, remote) {
  const base = Array.isArray(bundled) ? bundled : [];
  const live = Array.isArray(remote) ? remote : [];
  if (!live.length) return sortHymns(base);
  if (!base.length) return sortHymns(live);
  const byNumber = new Map();
  for (const h of base) byNumber.set(h.number, h);
  for (const h of live) {
    const existing = byNumber.get(h.number);
    byNumber.set(h.number, existing ? { ...existing, ...h, id: existing.id } : h);
  }
  return sortHymns([...byNumber.values()]);
}

export function findHymn(hymns, idOrNumber) {
  if (!Array.isArray(hymns) || idOrNumber == null) return null;
  const target = String(idOrNumber);
  return hymns.find((h) => String(h.id) === target)
    ?? hymns.find((h) => String(h.number) === target)
    ?? null;
}

export function collectionCount(remoteCount, bundledCount) {
  const bundled = Number(bundledCount) || 0;
  const remote = typeof remoteCount === "number" ? remoteCount : null;
  if (remote != null && remote > bundled) return remote;
  return bundled > 0 ? bundled : remote;
}
