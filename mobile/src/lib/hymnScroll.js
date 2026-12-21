// Smooth lyrics auto-scroll and active-stanza focus for singing hymns.
// Pure math so pace scaling, scroll clamping, and stanza spotlighting are unit-tested.

export const SCROLL_PACES = [
  { key: "0.5x", label: "0.5x", pxPerSec: 14 },
  { key: "0.75x", label: "0.75x", pxPerSec: 22 },
  { key: "1x", label: "1x", pxPerSec: 32 },
  { key: "1.25x", label: "1.25x", pxPerSec: 46 },
  { key: "1.5x", label: "1.5x", pxPerSec: 64 },
];

export const DEFAULT_PACE = 2; // 1x steady singing pace
export const PACE_KEY = "upcz.scrollPace";

export function clampPace(index) {
  const n = Number(index);
  if (!Number.isFinite(n)) return DEFAULT_PACE;
  return Math.max(0, Math.min(SCROLL_PACES.length - 1, Math.round(n)));
}

export function pixelsPerSecond(paceIndex, textScale = 1) {
  const pace = SCROLL_PACES[clampPace(paceIndex)];
  const scale = Number.isFinite(textScale) && textScale > 0 ? Math.max(0.75, textScale) : 1;
  return pace.pxPerSec * scale;
}

// Advance scroll position by one animation frame (clamped dt so background pauses never jump).
export function nextScrollOffset({ y, maxY, dtMs, pxPerSec }) {
  const limit = Math.max(0, Number(maxY) || 0);
  const current = Math.max(0, Number(y) || 0);
  if (limit <= 0 || current >= limit) return { y: limit, reachedEnd: true };
  const dt = Math.min(64, Math.max(0, Number(dtMs) || 0)) / 1000;
  const speed = Math.max(0, Number(pxPerSec) || 0);
  const next = current + dt * speed;
  if (next >= limit) return { y: limit, reachedEnd: true };
  return { y: next, reachedEnd: false };
}

// Pick which stanza sits in the Spotify-style reading focal zone (about a third down the screen).
export function activeStanzaIndex(stanzas, focalY) {
  if (!Array.isArray(stanzas) || stanzas.length === 0) return -1;
  const target = Number(focalY) || 0;
  let bestIndex = 0;
  let bestDist = Infinity;
  for (let i = 0; i < stanzas.length; i++) {
    const s = stanzas[i];
    if (!s || typeof s.y !== "number" || typeof s.height !== "number") continue;
    const top = s.y;
    const bottom = s.y + Math.max(0, s.height);
    if (target >= top && target <= bottom) return i;
    const dist = target < top ? top - target : target - bottom;
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  }
  return bestIndex;
}

// Ideal scroll offset to bring a tapped stanza into the upper-middle focal zone.
export function stanzaScrollTarget(stanza, viewportHeight, maxY) {
  if (!stanza || typeof stanza.y !== "number") return 0;
  const limit = Math.max(0, Number(maxY) || 0);
  const vp = Math.max(0, Number(viewportHeight) || 0);
  const desired = stanza.y - vp * 0.28;
  return Math.max(0, Math.min(limit, desired));
}
