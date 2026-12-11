import { time } from "./dates.mjs";

// "16:30:00" → "16:30" (24-hour, en-GB)
export function formatTime(value) {
  return time(value);
}
