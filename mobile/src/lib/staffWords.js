// Staff sermons and daily messages in the app (docs/design/STAFF-APP.md, T29). The same
// staff addresses as the website's dashboard, so the same rules and change history apply:
//   /staff/<branch>/sermons/            sermons (no removing: YouTube would bring them back)
//   /staff/<branch>/sermons/youtube/    a video's details from YouTube, before adding it
//   /staff/<branch>/messages/           daily messages
//   /staff/<branch>/ministers/          who a message is from
// Everything here is plain logic, tested in tests/staffWords.test.mjs.
import { shortDate } from "./staffContent.js";

export const VIDEO_LINK_MAX = 300;
export const SERMON_TITLE_MAX = 300;
export const SERMON_SERIES_MAX = 200;
export const VERSE_MAX = 100;
export const SERMON_DESCRIPTION_MAX = 5000;
export const MESSAGE_TITLE_MAX = 300;
export const VERSE_TEXT_MAX = 2000;
export const MESSAGE_TEXT_MAX = 10000;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com",
]);
const VIDEO_PATHS = new Set(["live", "shorts", "embed", "v"]);

const base = (branch, section) => `/staff/${encodeURIComponent(branch)}/${section}/`;

export function sermonsPath(branch, id) {
  return `${base(branch, "sermons")}${id ? `${Number(id)}/` : ""}`;
}

export function lookupPath(branch, link) {
  return `${base(branch, "sermons")}youtube/?video=${encodeURIComponent(String(link).trim().slice(0, VIDEO_LINK_MAX))}`;
}

export function messagesPath(branch, id, status = "") {
  if (id) return `${base(branch, "messages")}${Number(id)}/`;
  return status ? `${base(branch, "messages")}?status=${encodeURIComponent(status)}` : base(branch, "messages");
}

export function ministersPath(branch) {
  return base(branch, "ministers");
}

// The video in a YouTube link, or a bare video ID; "" for anything else. The same rule
// as the server's, so the app only asks YouTube about real links.
export function videoIdFrom(text) {
  const value = String(text ?? "").trim();
  if (VIDEO_ID.test(value)) return value;
  let url;
  try {
    url = new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  let candidate = "";
  if (host === "youtu.be" && parts.length) candidate = parts[0];
  else if (YOUTUBE_HOSTS.has(host)) {
    if (parts.length === 1 && parts[0] === "watch") candidate = url.searchParams.get("v") ?? "";
    else if (parts.length >= 2 && VIDEO_PATHS.has(parts[0])) candidate = parts[1];
  }
  return VIDEO_ID.test(candidate) ? candidate : "";
}

// Zambia is two hours ahead of UTC all year, with no summer time. Sermon times are
// shown and saved in Zambia's time, whatever the phone is set to.
const ZAMBIA_MS = 2 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");

export function zambiaParts(stamp) {
  const when = new Date(String(stamp ?? ""));
  if (!stamp || Number.isNaN(when.getTime())) return null;
  const z = new Date(when.getTime() + ZAMBIA_MS);
  return {
    day: `${z.getUTCFullYear()}-${pad(z.getUTCMonth() + 1)}-${pad(z.getUTCDate())}`,
    time: `${pad(z.getUTCHours())}:${pad(z.getUTCMinutes())}`,
  };
}

export function zambiaToday(now = new Date()) {
  return zambiaParts(now.toISOString()).day;
}

export function zambiaStamp(day, time) {
  return `${day}T${time}:00+02:00`;
}

// "Today", "Tomorrow", "Yesterday", else "Sun 20 Dec".
export function dayLabel(iso, today) {
  if (!ISO_DAY.test(String(iso ?? "")) || !ISO_DAY.test(String(today ?? ""))) return "";
  const days = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return shortDate(iso, Number(today.slice(0, 4)));
}

// ---- Sermons ----

export function emptySermon(today) {
  return { video: "", title: "", day: today, time: "10:00", series: "", reference_verse: "", description: "", is_hidden: false };
}

export function sermonForm(sermon) {
  const when = zambiaParts(sermon.preached_at) ?? { day: "", time: "" };
  return {
    title: sermon.title ?? "",
    day: when.day,
    time: when.time,
    series: sermon.series ?? "",
    reference_verse: sermon.reference_verse ?? "",
    description: sermon.description ?? "",
    is_hidden: Boolean(sermon.is_hidden),
  };
}

// The form after YouTube's details came back: its title, date and words, ready to check.
export function withDetails(form, details) {
  const when = zambiaParts(details.preached_at);
  return {
    ...form,
    title: details.title ? String(details.title).slice(0, SERMON_TITLE_MAX) : form.title,
    description: details.description ? String(details.description).slice(0, SERMON_DESCRIPTION_MAX) : form.description,
    ...(when ?? {}),
  };
}

export function sermonErrors(form, adding) {
  const errors = {};
  if (adding && !videoIdFrom(form.video)) errors.video = "Paste the link to a YouTube video.";
  if (!form.title.trim()) errors.title = "Give the sermon a title.";
  else if (form.title.trim().length > SERMON_TITLE_MAX) errors.title = `Keep the title under ${SERMON_TITLE_MAX} letters.`;
  if (!ISO_DAY.test(form.day)) errors.day = "Choose the day it was preached.";
  if (!HH_MM.test(form.time)) errors.time = "Choose the time.";
  if (form.series.trim().length > SERMON_SERIES_MAX) errors.series = `Keep the series under ${SERMON_SERIES_MAX} letters.`;
  if (form.reference_verse.trim().length > VERSE_MAX) errors.reference_verse = `Keep the verse under ${VERSE_MAX} letters.`;
  if (form.description.trim().length > SERMON_DESCRIPTION_MAX) errors.description = `Keep the description under ${SERMON_DESCRIPTION_MAX} letters.`;
  return errors;
}

export function sermonPayload(form, adding) {
  return {
    ...(adding ? { video: videoIdFrom(form.video) } : {}),
    title: form.title.trim(),
    preached_at: zambiaStamp(form.day, form.time),
    series: form.series.trim(),
    reference_verse: form.reference_verse.trim(),
    description: form.description.trim(),
    is_hidden: Boolean(form.is_hidden),
  };
}

// The line under a sermon in the list.
export function sermonState(sermon) {
  if (sermon.is_live) return { key: "live", label: "Live now" };
  if (sermon.is_hidden) return { key: "hidden", label: "Hidden from members" };
  return { key: "shown", label: "" };
}

export const LOOKUP_NOT_FOUND =
  "YouTube can't find this video. Check the link, and that the video is public or unlisted. You can still fill in its details below.";
export const LOOKUP_UNAVAILABLE = "YouTube's details couldn't be fetched just now. Fill them in below, or try again.";
export const LOOKUP_OFFLINE = "You're offline. Try again when you're back online.";

// What the YouTube lookup said:
// { kind: "found" | "not_found" | "unavailable" | "duplicate" | "bad" | "offline" | "signed_out" | "not_allowed", ... }
export function lookupAnswer(status, data) {
  if (status === 200 && data && typeof data === "object") {
    if (data.state === "found") return { kind: "found", details: data };
    if (data.state === "not_found") return { kind: "not_found", message: LOOKUP_NOT_FOUND };
    return { kind: "unavailable", message: LOOKUP_UNAVAILABLE };
  }
  if (status === 0) return { kind: "offline", message: LOOKUP_OFFLINE };
  if (status === 401) return { kind: "signed_out", message: "Please sign in as staff again, on the You page." };
  if (status === 403) return { kind: "not_allowed", message: "Your role can't manage this branch's sermons." };
  if (status === 400 && data && typeof data === "object") {
    const text = Array.isArray(data.video) ? String(data.video[0] ?? "") : "";
    if (data.sermon) return { kind: "duplicate", message: text || "This video is already in your sermons.", sermon: Number(data.sermon) };
    return { kind: "bad", message: text || "Paste the link to a YouTube video." };
  }
  return { kind: "unavailable", message: LOOKUP_UNAVAILABLE };
}

// ---- Daily messages ----

export const MESSAGE_FILTERS = [
  { key: "", label: "All" },
  { key: "pending_review", label: "To check" },
  { key: "published", label: "Published" },
];

export const SAME_DAY_HINT = "Unpublish the other message for this day first, then publish this one.";

// Where a message stands, in a few words.
export function messageState(message, today) {
  if (message.status === "published") {
    if (message.date > today) return { key: "scheduled", label: `Published, shows from ${dayLabel(message.date, today)}` };
    return { key: "published", label: "Published" };
  }
  if (message.status === "rejected") return { key: "rejected", label: "Turned down, not on the website" };
  return { key: "draft", label: message.ai_generated ? "AI draft to check" : "Draft, not on the website" };
}

export function emptyMessage(today, minister) {
  return { minister: minister ? String(minister) : "", date: today, title: "", reference_verse: "", verse_text: "", message: "" };
}

export function messageForm(message) {
  return {
    minister: message.minister ? String(message.minister) : "",
    date: message.date ?? "",
    title: message.title ?? "",
    reference_verse: message.reference_verse ?? "",
    verse_text: message.verse_text ?? "",
    message: message.message ?? "",
  };
}

export function messageErrors(form) {
  const errors = {};
  if (!form.minister) errors.minister = "Choose who the message is from.";
  if (!ISO_DAY.test(form.date)) errors.date = "Choose the day it shows.";
  if (!form.title.trim()) errors.title = "Give the message a title.";
  else if (form.title.trim().length > MESSAGE_TITLE_MAX) errors.title = `Keep the title under ${MESSAGE_TITLE_MAX} letters.`;
  if (form.reference_verse.trim().length > VERSE_MAX) errors.reference_verse = `Keep the verse under ${VERSE_MAX} letters.`;
  if (form.verse_text.trim().length > VERSE_TEXT_MAX) errors.verse_text = `Keep the verse under ${VERSE_TEXT_MAX} letters.`;
  if (!form.message.trim()) errors.message = "Write the message.";
  else if (form.message.trim().length > MESSAGE_TEXT_MAX) errors.message = `Keep the message under ${MESSAGE_TEXT_MAX} letters.`;
  return errors;
}

export function messagePayload(form, status) {
  return {
    minister: Number(form.minister),
    date: form.date,
    title: form.title.trim(),
    reference_verse: form.reference_verse.trim(),
    verse_text: form.verse_text.trim(),
    message: form.message.trim(),
    status,
  };
}

// The buttons a message's page offers, from where it stands now.
export function messageActions(status, adding) {
  if (status === "published") return { primary: { label: "Save changes", status: "published" }, secondary: { label: "Unpublish", status: "pending_review" } };
  return {
    primary: { label: "Publish", status: "published" },
    secondary: { label: adding ? "Save as a draft" : status === "rejected" ? "Move back to drafts" : "Save the draft", status: "pending_review" },
    turnDown: !adding && status === "pending_review",
  };
}
