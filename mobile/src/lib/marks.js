import { readJSON, writeJSON } from "./storage.js";

export const READ_ANNOUNCEMENTS = "upcz.readAnnouncements";

export async function readMarks(prefs, key) {
  const value = await readJSON(prefs, key, []);
  return Array.isArray(value) ? value.map(String) : [];
}

export async function writeMarks(prefs, key, list) {
  await writeJSON(prefs, key, list);
}

export async function markRead(prefs, key, id) {
  const marks = await readMarks(prefs, key);
  const value = String(id);
  if (marks.includes(value)) return marks;
  const next = [...marks, value];
  await writeMarks(prefs, key, next);
  return next;
}

export function unreadOf(items, marks) {
  const read = new Set(marks);
  return items.filter((item) => !read.has(String(item.id)));
}

export function unreadCount(items, marks) {
  return unreadOf(items, marks).length;
}

// Events the member has seen (T39). Opening Events marks everything on it as seen, so the
// calendar badge on Today counts only events added since.
export const SEEN_EVENTS = "upcz.seenEvents";
const SEEN_LIMIT = 400;

export async function markManyRead(prefs, key, ids) {
  const marks = await readMarks(prefs, key);
  const fresh = ids.map(String).filter((id) => !marks.includes(id));
  if (!fresh.length) return marks;
  const next = [...marks, ...fresh].slice(-SEEN_LIMIT);
  await writeMarks(prefs, key, next);
  return next;
}
