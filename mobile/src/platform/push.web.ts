// The web build (used for tests) has no Firebase. A test can give it an address by putting one
// in localStorage under "test.upczPushToken", so registering can be checked against the server.
import type { routeForPush } from "../lib/push.js";

type Route = NonNullable<ReturnType<typeof routeForPush>>;

export const setUpPushChannels = () => Promise.resolve();

export async function pushToken(): Promise<string | null> {
  try {
    return globalThis.localStorage?.getItem("test.upczPushToken") || null;
  } catch {
    return null;
  }
}

export const onPushTokenChanged = (_changed: (token: string) => void) => () => {};
export const onPushOpened = (_open: (route: Route) => void) => () => {};
