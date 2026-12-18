// Messages from the church's server (T35), through Firebase Cloud Messaging. The phone's address
// for them comes from expo-notifications; the server sends, Android shows them on the channels
// made here, and tapping one opens the page it is about (src/lib/push.js).
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { routeForPush } from "../lib/push.js";
import { SITE_URL } from "../lib/staff.js";

type Route = NonNullable<ReturnType<typeof routeForPush>>;
let channels: Promise<unknown> | null = null;

// Android needs each channel before a message on it arrives, so they are made at start. People
// can silence one in Android's settings and keep the rest.
export function setUpPushChannels() {
  if (Platform.OS !== "android") return Promise.resolve();
  channels ??= (async () => {
    // A message that arrives while the app is open still shows.
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    const importance = Notifications.AndroidImportance; // eslint-disable-line import/namespace -- re-exported through export *, which the rule can't follow
    await Notifications.setNotificationChannelAsync("live", {
      name: "Live services",
      description: "When your branch's service is live.",
      importance: importance.HIGH,
      lightColor: "#182868",
    });
    await Notifications.setNotificationChannelAsync("daily", {
      name: "Daily message and verse",
      description: "Each morning, when your minister has written one.",
      importance: importance.DEFAULT,
      lightColor: "#182868",
    });
    await Notifications.setNotificationChannelAsync("events", {
      name: "New events",
      description: "When your branch adds an event.",
      importance: importance.DEFAULT,
      lightColor: "#182868",
    });
    await Notifications.setNotificationChannelAsync("notices", {
      name: "Notices from your branch",
      description: "New notices your branch sends to members' phones.",
      importance: importance.DEFAULT,
      lightColor: "#182868",
    });
    await Notifications.setNotificationChannelAsync("staff", {
      name: "For staff",
      description: "Posts to approve, daily messages to check, meetings, work and documents for you.",
      importance: importance.HIGH,
      lightColor: "#182868",
    });
  })().catch(() => {});
  return channels;
}

// This phone's address for messages, or null where this build can't receive them (no Firebase
// in the build, or no Google Play services).
export async function pushToken(): Promise<string | null> {
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    return typeof token.data === "string" && token.data ? token.data : null;
  } catch {
    return null;
  }
}

// Firebase can give the phone a new address; the server is told it.
export function onPushTokenChanged(changed: (token: string) => void) {
  const sub = Notifications.addPushTokenListener((token) => {
    if (typeof token.data === "string" && token.data) changed(token.data);
  });
  return () => sub.remove();
}

// Tapping a message opens its page: while the app runs, and when the tap started the app.
export function onPushOpened(open: (route: Route) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const route = routeForPush(response.notification.request.content.data, { site: SITE_URL });
    if (route) open(route);
  });
  void (async () => {
    try {
      const last = await Notifications.getLastNotificationResponseAsync();
      const route = last ? routeForPush(last.notification.request.content.data, { cold: true, site: SITE_URL }) : null;
      if (route) {
        open(route);
        await Notifications.clearLastNotificationResponseAsync().catch(() => {});
      }
    } catch {
      // Nothing to open.
    }
  })();
  return () => sub.remove();
}
