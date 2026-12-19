import { formatDate, msg } from "./i18n/index.js";
import { readJSON, writeJSON } from "./storage.js";

export const FAV_KEY = "upcz.favs";
export const KINDS = ["messages", "verses", "sermons", "hymns"];

const LABELS = {
  messages: msg("Daily messages"),
  verses: msg("Daily verses"),
  sermons: msg("Sermons"),
  hymns: msg("Hymns"),
};

export function sectionLabel(kind) {
  return LABELS[kind] ?? kind;
}

export function emptyFavs() {
  return Object.fromEntries(KINDS.map((kind) => [kind, []]));
}

function validEntry(kind, f) {
  if (!f || f.id == null) return false;
  if (kind === "sermons") return Number.isInteger(f.id) && f.id > 0;
  if (kind === "verses") return typeof f.id === "string" && f.id.includes(":");
  return true;
}

export async function readFavs(prefs) {
  const value = await readJSON(prefs, FAV_KEY, null);
  const favs = emptyFavs();
  if (value && typeof value === "object") {
    for (const kind of KINDS) {
      if (Array.isArray(value[kind])) favs[kind] = value[kind].filter((f) => validEntry(kind, f));
    }
  }
  return favs;
}

export async function writeFavs(prefs, favs) {
  await writeJSON(prefs, FAV_KEY, favs);
}

export function isFaved(favs, kind, id) {
  return (favs?.[kind] ?? []).some((f) => String(f.id) === String(id));
}

export function dateLabel(iso) {
  if (!iso) return "";
  const day = String(iso).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const d = new Date(`${day}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return formatDate(d, "long");
}

export async function toggleFav(prefs, kind, item) {
  const favs = await readFavs(prefs);
  const list = favs[kind] ?? [];
  const id = String(item.id);
  const on = !list.some((f) => String(f.id) === id);
  favs[kind] = on
    ? [...list, {
      id: item.id,
      title: item.title,
      sub: item.sub ?? "",
      branchSlug: item.branchSlug ?? "",
      snapshot: item.snapshot ?? null,
      stale: false,
    }]
    : list.filter((f) => String(f.id) !== id);
  await writeFavs(prefs, favs);
  return { favs, on };
}

// What a heart saves: a small card plus the full snapshot, so it still opens offline.
export function messageFavItem(m, branchSlug = "") {
  return {
    id: m.id,
    title: m.title,
    sub: [dateLabel(m.date), m.reference_verse].filter(Boolean).join(" · "),
    branchSlug,
    snapshot: m,
  };
}

export function verseFavItem(v, branchSlug = "") {
  return {
    id: `${branchSlug}:${v.date}`,
    title: v.ref || "Daily verse",
    sub: dateLabel(v.date),
    branchSlug,
    snapshot: v,
  };
}

export function sermonFavItem(s, branchSlug = "") {
  return {
    id: s.id,
    title: s.title,
    sub: [dateLabel(s.preached_at), s.reference_verse].filter(Boolean).join(" · "),
    branchSlug,
    snapshot: s,
  };
}

export function hymnFavItem(h, label) {
  return {
    id: h.id,
    title: `${h.number}. ${h.title}`,
    sub: label ?? h.collection,
    branchSlug: "",
    snapshot: h,
  };
}

const CHECK_CAP = 200;

export function checkQuery(favs, branchSlug) {
  if (!branchSlug) return null;
  const sermons = (favs?.sermons ?? [])
    .filter((f) => f.branchSlug === branchSlug)
    .map((f) => f.id)
    .slice(0, CHECK_CAP);
  const messages = (favs?.messages ?? [])
    .filter((f) => f.branchSlug === branchSlug)
    .map((f) => f.id)
    .slice(0, CHECK_CAP);
  if (!sermons.length && !messages.length) return null;
  return `/app/favourites/check/?branch=${encodeURIComponent(branchSlug)}&sermons=${sermons.join(",")}&messages=${messages.join(",")}`;
}

// Reads storage fresh so a stale check can never bring back a favourite removed while in flight.
export async function applyStale(prefs, branchSlug, answer) {
  const favs = await readFavs(prefs);
  if (!branchSlug || !answer || typeof answer !== "object") return favs;
  const liveSermons = new Set((answer.sermons ?? []).map(String));
  const liveMessages = new Set((answer.messages ?? []).map(String));
  const next = {
    ...favs,
    sermons: favs.sermons.map((f) => (
      f.branchSlug === branchSlug ? { ...f, stale: !liveSermons.has(String(f.id)) } : f
    )),
    messages: favs.messages.map((f) => (
      f.branchSlug === branchSlug ? { ...f, stale: !liveMessages.has(String(f.id)) } : f
    )),
  };
  await writeFavs(prefs, next);
  return next;
}
