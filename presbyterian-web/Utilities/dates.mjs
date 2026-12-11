// One date and time format across the website, dashboard and email: en-GB,
// 24-hour clock, Africa/Lusaka time, no AM/PM and no dashes in ranges (T13, Part F / U-12).

export const TIME_ZONE = "Africa/Lusaka";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_ONLY = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

function toDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value).trim();
  if (!text) return null;
  const parsed = DATE_ONLY.test(text) ? new Date(`${text}T12:00:00Z`) : new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function fmt(date, options) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...options }).format(date);
}

function lusakaYear(date) {
  return fmt(date, { year: "numeric" });
}

// "Thursday 17 December", plus the year when it isn't this year.
export function longDate(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return "";
  const ref = toDate(now) || new Date();
  const sameYear = lusakaYear(date) === lusakaYear(ref);
  return fmt(date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).replace(",", "");
}

// "17 Dec"
export function shortDate(value) {
  const date = toDate(value);
  if (!date) return "";
  return fmt(date, { day: "numeric", month: "short" });
}

// "17 Dec 2026" (when the year is always wanted, e.g. archive or audit lists)
export function shortDateWithYear(value) {
  const date = toDate(value);
  if (!date) return "";
  return fmt(date, { day: "numeric", month: "short", year: "numeric" });
}

// "Dec 2026"
export function monthYear(value) {
  const date = toDate(value);
  if (!date) return "";
  return fmt(date, { month: "short", year: "numeric" });
}

// "09:00" (24-hour)
export function time(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") {
    const match = value.trim().match(CLOCK_ONLY);
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      }
    }
  }
  const date = toDate(value);
  if (!date) return "";
  return fmt(date, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

// "09:00 to 11:00", or just the start time when there is no end.
export function timeRange(start, end) {
  const s = time(start);
  if (!s) return "";
  const e = time(end);
  return e ? `${s} to ${e}` : s;
}

// Stamp parts in Africa/Lusaka: { day: "17", month: "Dec", monthLong: "December", year: "2026", weekday: "Thursday" }
export function dateParts(value) {
  const date = toDate(value);
  if (!date) return null;
  return {
    day: fmt(date, { day: "numeric" }),
    month: fmt(date, { month: "short" }),
    monthLong: fmt(date, { month: "long" }),
    year: fmt(date, { year: "numeric" }),
    weekday: fmt(date, { weekday: "long" }),
  };
}
