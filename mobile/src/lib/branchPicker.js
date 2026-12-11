export const MAX_VISIBLE_BRANCHES = 6;

export function filterBranches(branches, query) {
  const q = query.trim().toLowerCase();
  if (!q) return branches;
  return branches.filter((b) => b.name.toLowerCase().includes(q) || b.slug.includes(q));
}

export function visibleBranches(branches, query, limit = MAX_VISIBLE_BRANCHES) {
  const matched = filterBranches(branches, query);
  return {
    items: matched.slice(0, limit),
    hasMore: matched.length > limit,
  };
}
