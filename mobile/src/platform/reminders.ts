// Event reminders on the phone (expo-notifications). The plan comes from src/lib/reminders.js.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { reconcileReminders, reminderIds, reminderPlan } from "../lib/reminders.js";
import { POST_REMINDER_PREFIX, postFromReminder, postReminderPlan, reconcilePostReminders } from "../lib/socialPosts.js";

const CHANNEL = "events";
const POSTS_CHANNEL = "posts";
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
      await Notifications.setNotificationChannelAsync(POSTS_CHANNEL, {
        name: "Posts to send",
        description: "When a Facebook or WhatsApp post you planned is due.",
        // eslint-disable-next-line import/namespace -- re-exported through export *, which the rule can't follow
        importance: Notifications.AndroidImportance.HIGH,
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

// Staff: a reminder at the planned time of each post this person planned (T33). Asks for
// permission only when `ask` is set (they have just planned one); otherwise works quietly
// if reminders are already allowed.
type PostLike = Parameters<typeof postReminderPlan>[0][number];

export async function syncPostReminders(posts: PostLike[], scope: string, ask = false) {
  const status = ask ? await askForReminders() : await reminderStatus();
  if (status !== "granted") return false;
  try {
    await setUp();
    const pending = (await Notifications.getAllScheduledNotificationsAsync()).map((r) => ({ id: r.identifier, extra: r.content.data }));
    const { cancel, schedule } = reconcilePostReminders(pending, postReminderPlan(posts, scope), scope);
    for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    for (const plan of schedule) {
      await Notifications.scheduleNotificationAsync({
        identifier: plan.id,
        content: { title: plan.title, body: plan.body, data: plan.data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at, channelId: POSTS_CHANNEL },
      });
    }
    return true;
  } catch {
    return false;
  }
}

// Opening a post's reminder opens the post.
export function onPostReminderOpened(open: (post: { id: string; scope: string }) => void) {
  void setUp();
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const post = postFromReminder(response.notification.request.content.data);
    if (post) open(post);
  });
  return () => sub.remove();
}

// Signing out takes this person's post reminders off the phone.
export async function cancelPostReminders() {
  try {
    for (const r of await Notifications.getAllScheduledNotificationsAsync()) {
      if (r.identifier.startsWith(POST_REMINDER_PREFIX)) await Notifications.cancelScheduledNotificationAsync(r.identifier).catch(() => {});
    }
  } catch {
    // Nothing to read: nothing to cancel.
  }
}
