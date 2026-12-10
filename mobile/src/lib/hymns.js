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
