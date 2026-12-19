import { formatDate, t } from "./i18n/index.js";

export function localIso(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayIso(now = new Date()) {
  return localIso(now);
}

export function sortRecentFirst(events) {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return String(b.start_time ?? "").localeCompare(String(a.start_time ?? ""));
  });
}

export function isToday(event, today) {
  return event.date === today;
}

export function eventLabel(event, today) {
  if (event.date === today) return t("Today");
  const day = new Date(`${event.date}T12:00:00`);
  const todayDate = new Date(`${today}T12:00:00`);
  const diffDays = Math.round((day - todayDate) / 86_400_000);
  if (diffDays === 1) return t("Tomorrow");
  if (diffDays === -1) return t("Yesterday");
  const base = formatDate(day, "dayMonth");
  return day.getFullYear() === todayDate.getFullYear() ? base : `${base} ${day.getFullYear()}`;
}

export function splitEvents(events, today) {
  const up = [];
  const past = [];
  for (const event of events) {
    if (event.date >= today) up.push(event);
    else past.push(event);
  }
  up.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return String(a.start_time ?? "").localeCompare(String(b.start_time ?? ""));
  });
  past.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return String(b.start_time ?? "").localeCompare(String(a.start_time ?? ""));
  });
  return { upcoming: up, past };
}

export function dayAria(iso, dot) {
  const label = formatDate(iso, "dayMonth");
  if (dot?.event && dot?.sermon) return t("{day}, events and a sermon", { day: label });
  if (dot?.event) return t("{day}, events", { day: label });
  if (dot?.sermon) return t("{day}, sermon", { day: label });
  return label;
}

export function upcoming(events, today) {
  return events.filter((e) => e.date >= today);
}

export function pastEvents(events, today) {
  return events.filter((e) => e.date < today);
}

export function eventsOnDate(events, isoDate) {
  return events.filter((e) => e.date === isoDate);
}

export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - startOffset);
  const weeks = [];
  for (let w = 0; w < 6; w += 1) {
    const week = [];
    for (let d = 0; d < 7; d += 1) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      week.push({ iso: localIso(day), inMonth: day.getMonth() === month, day: day.getDate() });
    }
    weeks.push(week);
  }
  return weeks;
}

export function dotsFor({ events = [], sermons = [], added = [] }) {
  const dots = {};
  for (const event of events) {
    const existing = dots[event.date] ?? {};
    dots[event.date] = {
      ...existing,
      event: true,
      added: existing.added === true || added.includes(String(event.id)),
    };
  }
  for (const sermon of sermons) {
    const iso = String(sermon.preached_at ?? "").slice(0, 10);
    if (iso) dots[iso] = { ...(dots[iso] ?? {}), sermon: true };
  }
  return dots;
}

export function formatTime(value) {
  return String(value ?? "").slice(0, 5);
}

// "PT1H2M3S" → "1 h 2 min", "PT31M10S" → "31 min", "PT45S" → "Under 1 min"; anything else → "".
export function formatDuration(iso) {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso ?? ""));
  if (!match || !(match[1] || match[2] || match[3])) return "";
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  if (!hours && !minutes) return t("Under 1 min");
  return [hours ? t("{count} h", { count: hours }) : "", minutes ? t("{count} min", { count: minutes }) : ""].filter(Boolean).join(" ");
}

// Events from today on that the member has not seen yet (T39), for the badge on Today.
export function newEvents(events, seen, today) {
  const read = new Set((seen ?? []).map(String));
  return upcoming(events ?? [], today).filter((e) => !read.has(String(e.id)));
}

// What the badge shows: the number, or "9+" so it stays small.
export function badgeText(count) {
  if (!count || count < 1) return "";
  return count > 9 ? "9+" : String(count);
}
