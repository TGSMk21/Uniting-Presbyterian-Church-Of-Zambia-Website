// Event reminders on the phone (expo-notifications). The plan comes from src/lib/reminders.js.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { reconcileReminders, reminderIds, reminderPlan } from "../lib/reminders.js";

const CHANNEL = "events";
let ready: Promise<unknown> | null = null;

function setUp() {
  ready ??= (async () => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: "Event reminders",
        description: "The evening before and the morning of an event you added.",
        // eslint-disable-next-line import/namespace -- re-exported through export *, which the rule can't follow
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: "#182868",
      });
    }
  })().catch(() => {});
  return ready;
}

export type ReminderStatus = "granted" | "denied" | "prompt" | "unavailable";

// Read-only: never shows the permission prompt.
export async function reminderStatus(): Promise<ReminderStatus> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return "granted";
    return p.canAskAgain ? "prompt" : "denied";
  } catch {
    return "unavailable";
  }
}

export async function askForReminders(): Promise<ReminderStatus> {
  try {
    await setUp();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return "granted";
    if (!current.canAskAgain) return "denied";
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted ? "granted" : "denied";
  } catch {
    return "unavailable";
  }
}

type EventLike = { id: number | string; title: string; date: string; start_time?: string | null; location?: string };

export async function scheduleEventReminders(event: EventLike, branchSlug: string) {
  if ((await askForReminders()) !== "granted") return false;
  await cancelEventReminders(event.id);
  try {
    for (const plan of reminderPlan(event)) {
      await Notifications.scheduleNotificationAsync({
        identifier: plan.id,
        content: {
          title: plan.title,
          body: plan.body,
          data: { eventId: String(event.id), branchSlug, date: event.date, start_time: event.start_time ?? "" },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at, channelId: CHANNEL },
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function cancelEventReminders(eventId: number | string) {
  for (const id of reminderIds(eventId)) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  }
}

export async function cancelAllReminders() {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

// Keeps reminders in step with the branch's events: gone events lose them, moved ones move.
export async function syncReminders(events: EventLike[], branchSlug: string, addedIds: string[]) {
  if ((await reminderStatus()) !== "granted") return;
  try {
    const pending = (await Notifications.getAllScheduledNotificationsAsync()).map((r) => ({
      id: r.identifier,
      extra: r.content.data,
    }));
    const { cancel, reschedule } = reconcileReminders(pending, events, branchSlug);
    for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    const added = new Set(addedIds.map(String));
    for (const event of reschedule) {
      if (added.has(String(event.id))) await scheduleEventReminders(event, branchSlug);
    }
  } catch {
    // The list of reminders couldn't be read: leave them as they are.
  }
}

// Opening a reminder opens its event.
export function onReminderOpened(open: (eventId: string) => void) {
  void setUp();
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const id = response.notification.request.content.data?.eventId;
    if (typeof id === "string" && /^\d+$/.test(id)) open(id);
  });
  return () => sub.remove();
}
