// Where the phone is, once, for "Find the nearest branch to me" (T42). Asked only when someone
// taps it; never in the background, never sent anywhere.
import * as Location from "expo-location";
import { Linking } from "react-native";

export type Place = { lat: number; lng: number };
export type FindResult = { ok: true; place: Place } | { ok: false; reason: "denied" | "blocked" | "off" | "timeout" };

const WAIT_MS = 15000;

function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export async function findMe(): Promise<FindResult> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") return { ok: false, reason: permission.canAskAgain === false ? "blocked" : "denied" };
    const on = await Location.hasServicesEnabledAsync().catch(() => true);
    if (!on) return { ok: false, reason: "off" };
    // A place the phone already knows from the last few minutes answers at once; otherwise ask.
    const recent = await within(Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000, requiredAccuracy: 3000 }), 3000);
    const fix = recent ?? (await within(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), WAIT_MS));
    if (!fix) return { ok: false, reason: "timeout" };
    return { ok: true, place: { lat: fix.coords.latitude, lng: fix.coords.longitude } };
  } catch {
    return { ok: false, reason: "timeout" };
  }
}

export function openSettings() {
  void Linking.openSettings().catch(() => {});
}
