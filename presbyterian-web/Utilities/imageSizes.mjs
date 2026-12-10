// Responsive image attributes for public <img> tags (T11).
// Returns {} when no srcset exists (e.g. default assets or photos uploaded before T11),
// so the <img> renders identically to before.
export function imgSizeProps(srcset, sizes) {
  const value = typeof srcset === "string" ? srcset.trim() : "";
  if (!value) return {};
  return { srcSet: value, sizes };
}
