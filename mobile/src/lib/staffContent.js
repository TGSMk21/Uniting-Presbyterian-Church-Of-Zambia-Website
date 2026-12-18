// Staff notices and events in the app (docs/design/STAFF-APP.md, T28). The same staff
// addresses as the website's dashboard, so the same rules and change history apply:
//   /staff/<branch>/announcements/   notices
//   /staff/<branch>/activities/      events, with /<id>/photos/ to add a photo
// Everything here is plain logic, tested in tests/staffContent.test.mjs.

export const NOTICE_TITLE_MAX = 200;
export const NOTICE_BODY_MAX = 2000;
export const EVENT_TITLE_MAX = 300;
export const EVENT_PLACE_MAX = 300;
export const EVENT_DETAILS_MAX = 5000;
export const MAX_PHOTOS = 12; // the server's limit per event
export const PHOTO_SIDE = 1600; // the website re-saves photos at this size; no point sending more
export const UPLOAD_TIMEOUT_MS = 60000;

export const OFFLINE_SAVE = "You're offline. Your changes are still here: try again when you're back online.";
export const SIGNED_OUT = "Please sign in as staff again, on the You page.";
export const NOT_ALLOWED = "Your role can't manage this branch's content.";
export const NOT_SAVED = "This couldn't be saved just now. Please try again in a moment.";
export const GONE = "This was removed, perhaps on the website. Go back to see the list.";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

// The branches this person may manage, their own first.
export function manageableBranches(me) {
  const list = Array.isArray(me?.content_branches) ? me.content_branches : [];
  const own = me?.branch?.slug;
  return [...list].sort((a, b) => (a.slug === own ? -1 : b.slug === own ? 1 : String(a.name).localeCompare(String(b.name))));
}

export function noticesPath(branch, id) {
  return `/staff/${encodeURIComponent(branch)}/announcements/${id ? `${Number(id)}/` : ""}`;
}

export function eventsPath(branch, id) {
  return `/staff/${encodeURIComponent(branch)}/activities/${id ? `${Number(id)}/` : ""}`;
}

export function photosPath(branch, id, photoId) {
  return `${eventsPath(branch, id)}photos/${photoId ? `${Number(photoId)}/` : ""}`;
}

// "18:30:00" or "18:30" to "18:30"; anything else to "".
export function hhmm(value) {
  const text = String(value ?? "").slice(0, 5);
  return HH_MM.test(text) ? text : "";
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "Sun 20 Dec", with the year when it isn't this year. Written out by hand so it reads
// the same on every phone, whatever its date formatting.
export function shortDate(iso, thisYear = new Date().getFullYear()) {
  if (!ISO_DAY.test(String(iso ?? ""))) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  if (day.getUTCMonth() !== m - 1 || day.getUTCDate() !== d) return "";
  const weekday = DAYS[day.getUTCDay()];
  const label = `${weekday} ${d} ${MONTHS[m - 1]}`;
  return y === thisYear ? label : `${label} ${y}`;
}

// Where a notice stands for members today.
export function noticeState(notice, today) {
  const year = Number(String(today).slice(0, 4));
  if (notice.starts_on > today) return { key: "waiting", label: `Shows from ${shortDate(notice.starts_on, year)}` };
  if (notice.ends_on && notice.ends_on < today) return { key: "ended", label: `Ended ${shortDate(notice.ends_on, year)}` };
  if (notice.is_pinned) return { key: "pinned", label: "Pinned, showing now" };
  return { key: "showing", label: notice.ends_on ? `Showing until ${shortDate(notice.ends_on, year)}` : "Showing now" };
}

// A new notice goes to members' phones unless the writer turns it off (T35).
export function emptyNotice(today) {
  return { title: "", body: "", starts_on: today, ends_on: "", is_pinned: false, send_to_phones: true };
}

export function noticeForm(notice) {
  return {
    title: notice.title ?? "",
    body: notice.body ?? "",
    starts_on: notice.starts_on ?? "",
    ends_on: notice.ends_on ?? "",
    is_pinned: Boolean(notice.is_pinned),
    send_to_phones: Boolean(notice.send_to_phones),
  };
}

// What happened to a notice's message to members' phones (T35), in a sentence, or "".
// `phones` is the server's { state, count, at }; times are Zambia's (UTC+2 all year).
export function phonesLine(phones, now = new Date()) {
  if (!phones || typeof phones !== "object") return "";
  if (phones.state === "sent") {
    const n = Number(phones.count) || 0;
    if (!n) return "Sent to members' phones. No phones had notices turned on yet.";
    return `Sent to ${n} ${n === 1 ? "phone" : "phones"}.`;
  }
  if (phones.state === "dropped") return "Not sent to phones: it was no longer current.";
  if (phones.state !== "waiting") return "";
  const at = new Date(phones.at);
  if (Number.isNaN(at.getTime()) || at <= now) return "Going to members' phones now.";
  const zambia = new Date(at.getTime() + 2 * 60 * 60 * 1000);
  const time = `${String(zambia.getUTCHours()).padStart(2, "0")}:${String(zambia.getUTCMinutes()).padStart(2, "0")}`;
  const day = zambia.toISOString().slice(0, 10);
  return `Goes to members' phones at ${time} on ${shortDate(day, now.getUTCFullYear())}.`;
}

export function noticeErrors(form) {
  const errors = {};
  if (!form.title.trim()) errors.title = "Give the notice a title.";
  else if (form.title.trim().length > NOTICE_TITLE_MAX) errors.title = `Keep the title under ${NOTICE_TITLE_MAX} letters.`;
  if (!form.body.trim()) errors.body = "Write what the notice says.";
  else if (form.body.trim().length > NOTICE_BODY_MAX) errors.body = `Keep the notice under ${NOTICE_BODY_MAX} letters.`;
  if (!ISO_DAY.test(form.starts_on)) errors.starts_on = "Choose the first day it shows.";
  if (form.ends_on && form.starts_on && form.ends_on < form.starts_on) errors.ends_on = "The last day can't be before the first day.";
  return errors;
}

export function noticePayload(form) {
  return {
    title: form.title.trim(),
    body: form.body.trim(),
    starts_on: form.starts_on,
    ends_on: form.ends_on || null,
    is_pinned: Boolean(form.is_pinned),
    send_to_phones: Boolean(form.send_to_phones),
  };
}

export function emptyEvent(today) {
  return { title: "", date: today, start_time: "", end_time: "", location: "", details: "" };
}

export function eventForm(event) {
  return {
    title: event.title ?? "",
    date: event.date ?? "",
    start_time: hhmm(event.start_time),
    end_time: hhmm(event.end_time),
    location: event.location ?? "",
    details: event.details ?? "",
  };
}

export function eventErrors(form) {
  const errors = {};
  if (!form.title.trim()) errors.title = "Give the event a title.";
  else if (form.title.trim().length > EVENT_TITLE_MAX) errors.title = `Keep the title under ${EVENT_TITLE_MAX} letters.`;
  if (!ISO_DAY.test(form.date)) errors.date = "Choose the day of the event.";
  if (!HH_MM.test(form.start_time)) errors.start_time = "Choose when it starts.";
  if (!HH_MM.test(form.end_time)) errors.end_time = "Choose when it ends.";
  else if (HH_MM.test(form.start_time) && form.end_time <= form.start_time) errors.end_time = "The end time must be after the start time.";
  if (!form.location.trim()) errors.location = "Say where it is.";
  else if (form.location.trim().length > EVENT_PLACE_MAX) errors.location = `Keep the place under ${EVENT_PLACE_MAX} letters.`;
  if (!form.details.trim()) errors.details = "Say a little about the event.";
  else if (form.details.trim().length > EVENT_DETAILS_MAX) errors.details = `Keep the details under ${EVENT_DETAILS_MAX} letters.`;
  return errors;
}

export function eventPayload(form) {
  return {
    title: form.title.trim(),
    date: form.date,
    start_time: form.start_time,
    end_time: form.end_time,
    location: form.location.trim(),
    details: form.details.trim(),
  };
}

export function sameForm(a, b) {
  return Object.keys({ ...a, ...b }).every((key) => (a[key] ?? "") === (b[key] ?? ""));
}

// What the API said, as one message and the fields it named:
// { message, fields: { name: "..." }, signedOut, gone }.
export function saveProblem(status, data) {
  if (status === 0) return { message: OFFLINE_SAVE, fields: {} };
  if (status === 401) return { message: SIGNED_OUT, fields: {}, signedOut: true };
  if (status === 403) return { message: NOT_ALLOWED, fields: {} };
  if (status === 404) return { message: GONE, fields: {}, gone: true };
  if (status === 400 && data && typeof data === "object") {
    const fields = {};
    let message = "";
    for (const [name, value] of Object.entries(data)) {
      const text = Array.isArray(value) ? String(value[0] ?? "") : typeof value === "string" ? value : "";
      if (!text) continue;
      if (name === "non_field_errors" || name === "detail") message = text;
      else fields[name] = text;
    }
    return { message: message || (Object.keys(fields).length ? "Please check the highlighted fields." : NOT_SAVED), fields };
  }
  return { message: NOT_SAVED, fields: {} };
}

export const OFFLINE_LIST = "You're offline. Pull down to try again when you're back online.";
export const NOT_LOADED = "The list couldn't be loaded just now. Pull down to try again.";

// Why a list didn't load: { message, signedOut }.
export function loadProblem(status) {
  if (status === 0) return { message: OFFLINE_LIST, signedOut: false };
  if (status === 401) return { message: SIGNED_OUT, signedOut: true };
  if (status === 403) return { message: NOT_ALLOWED, signedOut: false };
  return { message: NOT_LOADED, signedOut: false };
}

// The size to shrink a photo to, keeping its shape; null if it is already small enough.
export function shrinkTo(width, height, side = PHOTO_SIDE) {
  if (!(width > 0) || !(height > 0)) return null;
  const longest = Math.max(width, height);
  if (longest <= side) return null;
  return width >= height
    ? { width: side, height: Math.round((height * side) / width) }
    : { width: Math.round((width * side) / height), height: side };
}

// A page of a staff list: { results, next } from the API's pages, or a plain list.
export function pageOf(data) {
  if (Array.isArray(data)) return { results: data, next: false };
  return { results: Array.isArray(data?.results) ? data.results : [], next: Boolean(data?.next) };
}
