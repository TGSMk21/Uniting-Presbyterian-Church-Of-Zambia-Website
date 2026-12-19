// "Find the nearest branch to me" (T42), as on the website's Find a branch page. The phone's
// place stays on the phone: the distances are worked out here and nothing is sent.
import { msg, t } from "./i18n/index.js";

const EARTH_RADIUS_KM = 6371;
const rad = (deg) => (deg * Math.PI) / 180;
const hasPoint = (b) => Number.isFinite(b?.lat) && Number.isFinite(b?.lng);

// Great-circle (haversine) distance between two { lat, lng } points.
export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

// Nearest first, each with its distance; branches with no map point keep their order at the end,
// with km null.
export function byDistance(branches, from) {
  return (branches || [])
    .map((b, i) => ({ ...b, km: from && hasPoint(b) ? distanceKm(from, b) : null, i }))
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || a.i - b.i)
    .map(({ i, ...b }) => b);
}

// The closest branch with a map point, or null.
export function nearestBranch(branches, from) {
  const [first] = byDistance(branches, from);
  return first && first.km != null ? first : null;
}

// "Under 1 km away", "About 3 km away", "About 120 km away".
export function distanceWords(km) {
  if (km == null || !Number.isFinite(km)) return "";
  if (km < 1) return t("Under 1 km away");
  return t("About {count} km away", { count: Math.round(km) });
}

// What went wrong finding the phone, in words for the person.
const PROBLEMS = {
  denied: msg("Location is off for UPCZ, so we can't find the nearest branch. You can choose yours from the list."),
  blocked: msg("Location is off for UPCZ. Turn it on in your phone's settings, or choose your branch from the list."),
  off: msg("Your phone's location is turned off. Turn it on and try again, or choose your branch from the list."),
  timeout: msg("We couldn't find where you are just now. Please try again, or choose your branch from the list."),
  none: msg("None of the branches has a place on the map yet. Please choose yours from the list."),
};

export function locationProblem(reason) {
  return t(PROBLEMS[reason] ?? PROBLEMS.timeout);
}
