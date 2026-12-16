// Event reminders: the evening before at 18:00 and the morning of at 07:00. The plan is
// worked out here; src/platform/reminders.ts hands it to the phone.
import { formatTime } from "./events.js";

export function reminderIds(eventId) {
  return [`upcz-ev${eventId}-eve`, `upcz-ev${eventId}-day`];
}

export function reminderPlan(event, now = new Date()) {
  const start = formatTime(event.start_time) || "09:00";
  const day = new Date(`${event.date}T12:00:00`);
  const evening = new Date(day);
  evening.setDate(evening.getDate() - 1);
  evening.setHours(18, 0, 0, 0);
  const morning = new Date(day);
  morning.setHours(7, 0, 0, 0);
  const location = event.location ? ` · ${event.location}` : "";
  const plans = [
    { id: reminderIds(event.id)[0], at: evening, title: event.title, body: `Tomorrow at ${start}${location}` },
    { id: reminderIds(event.id)[1], at: morning, title: event.title, body: `Today at ${start}${location}` },
  ];
  return plans.filter((plan) => plan.at > now);
}

// Pure: decides what to cancel and what to reschedule, for ONE branch only.
// pending: [{ id, extra }] from getPending(). events: that branch's current list.
// Reminders of other branches, or with no extra, are never touched.
export function reconcileReminders(pending, events, branchSlug) {
  const cancel = [];
  const reschedule = [];
  const seen = new Set();
  const byId = new Map(events.map((e) => [String(e.id), e]));
  for (const n of pending) {
    const extra = n.extra;
    if (!extra || extra.branchSlug !== branchSlug || extra.eventId == null) continue;
    const event = byId.get(String(extra.eventId));
    if (!event) {
      cancel.push(n.id);
    } else if (String(extra.date) !== String(event.date) || String(extra.start_time) !== String(event.start_time ?? "")) {
      if (!seen.has(String(event.id))) {
        seen.add(String(event.id));
        reschedule.push(event);
      }
    }
  }
  return { cancel, reschedule };
}
