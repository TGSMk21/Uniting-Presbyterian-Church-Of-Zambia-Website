import { KEYS, readJSON, writeJSON } from "./storage.js";

// Set at build time (EXPO_PUBLIC_API_URL, from the UPCZ_API_URL repository variable).
// Expo only fills it in when it is written out in full like this.
export const API_BASE = String(process.env.EXPO_PUBLIC_API_URL || "https://upcz-backend.onrender.com/api").replace(/\/+$/, "");

// With their map points as the dashboard had them on 19 December 2026, so "Find the nearest
// branch to me" works even on a first open without the internet (T42).
export const FALLBACK_BRANCHES = [
  { slug: "chawama", name: "Chawama Presbyterian Church", lat: -15.459, lng: 28.2826 },
  { slug: "chilanga", name: "Chilanga Presbyterian Church", lat: -15.5588, lng: 28.2755 },
  { slug: "david-livingstone-memorial", name: "David Livingstone Memorial Presbyterian Church", lat: -17.8531, lng: 25.8614 },
  { slug: "kabanana", name: "Kabanana Presbyterian Church", lat: -15.352, lng: 28.3083 },
  { slug: "kanyama", name: "Kanyama Presbyterian Church", lat: -15.4364, lng: 28.2368 },
  { slug: "kabwata", name: "Kabwata Presbyterian Church", lat: -15.4333, lng: 28.3071 },
  { slug: "kaunda-square", name: "Kaunda Square Presbyterian Church", lat: -15.3747, lng: 28.3562 },
  { slug: "matero", name: "Matero Presbyterian Church", lat: -15.3822, lng: 28.2621 },
  { slug: "misisi", name: "Misisi Presbyterian Church", lat: -15.438, lng: 28.2818 },
  { slug: "st-columbus-kabwe", name: "St Columbus Presbyterian Church, Kabwe", lat: -14.4434, lng: 28.4465 },
];

// A branch's map point, as numbers, or null when it has none (or an empty 0, 0).
export function mapPoint(item) {
  const lat = Number(item?.lat ?? item?.latitude);
  const lng = Number(item?.lng ?? item?.longitude);
  const given = (item?.lat ?? item?.latitude) != null && (item?.lng ?? item?.longitude) != null;
  if (!given || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { lat, lng };
}

const SLUG_RE = /^[a-z0-9-]+$/;

export function parseBranches(payload) {
  const list = Array.isArray(payload) ? payload : payload?.results;
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || typeof item.slug !== "string" || typeof item.name !== "string") continue;
    const name = item.name.trim();
    if (!SLUG_RE.test(item.slug) || !name || seen.has(item.slug)) continue;
    seen.add(item.slug);
    const point = mapPoint(item);
    out.push(point ? { slug: item.slug, name, ...point } : { slug: item.slug, name });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchJSON(url, { fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), timeoutMs);
  let expire;
  const expired = new Promise((_, reject) => {
    expire = reject;
  });
  const expiredTimer = setTimeout(() => expire(new Error("timeout")), timeoutMs);
  try {
    const res = await Promise.race([
      fetchImpl(url, { signal: controller.signal, headers: { accept: "application/json" } }),
      expired,
    ]);
    if (!res.ok) throw new Error(`http ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(abortTimer);
    clearTimeout(expiredTimer);
  }
}

export async function loadBranches({ prefs, fetchImpl, timeoutMs = 8000, now = () => Date.now() }) {
  try {
    const branches = parseBranches(await fetchJSON(`${API_BASE}/branches/`, { fetchImpl, timeoutMs }));
    if (!branches.length) throw new Error("empty list");
    await writeJSON(prefs, KEYS.branches, { at: now(), list: branches });
    return { branches, source: "api" };
  } catch {
    const cached = await readJSON(prefs, KEYS.branches, null);
    if (cached?.list?.length) return { branches: parseBranches(cached.list), source: "cache" };
    return { branches: FALLBACK_BRANCHES, source: "fallback" };
  }
}
