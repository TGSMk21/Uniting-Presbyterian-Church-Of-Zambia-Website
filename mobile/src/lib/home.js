import { formatDate, msg, t, tn } from "./i18n/index.js";

export function homeKey(branchSlug) {
  return `upcz.home.${branchSlug}`;
}

export function timeAgo(at, now) {
  const diff = Math.max(0, now - at);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t("just now");
  if (minutes < 60) return tn(minutes, "1 minute ago", "{count} minutes ago");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return tn(hours, "1 hour ago", "{count} hours ago");
  const days = Math.floor(hours / 24);
  if (days === 1) return t("yesterday");
  if (days < 7) return tn(days, "1 day ago", "{count} days ago");
  return formatDate(at, "long");
}

export function homeSlots(data) {
  const slots = ["greeting"];
  if (data?.live) slots.push("live");
  if (data?.events?.some((event) => event.date === data.date)) slots.push("today-event");
  if (data?.verse) slots.push("verse");
  if (data?.daily_message) slots.push("message");
  if (data?.sermons?.length) slots.push("sermons");
  if (data?.events?.length) slots.push("events");
  return slots;
}

// Where members can follow their branch (T33), from the home answer's "links". Only https
// addresses on the site each says it is, so a tap always goes where the label says.
const FOLLOW = [
  { key: "whatsapp", label: msg("WhatsApp channel"), hosts: ["whatsapp.com", "chat.whatsapp.com", "wa.me"] },
  { key: "facebook", label: msg("Facebook page"), hosts: ["facebook.com", "fb.com", "m.facebook.com", "web.facebook.com"] },
  { key: "youtube", label: msg("YouTube channel"), hosts: ["youtube.com", "m.youtube.com"] },
];

export function followLinks(links) {
  const out = [];
  for (const { key, label, hosts } of FOLLOW) {
    const url = typeof links?.[key] === "string" ? links[key].trim() : "";
    let host = "";
    try {
      const parsed = new URL(url);
      host = parsed.protocol === "https:" ? parsed.hostname.toLowerCase().replace(/^www\./, "") : "";
    } catch {
      host = "";
    }
    if (host && hosts.includes(host)) out.push({ key, label, url });
  }
  return out;
}
