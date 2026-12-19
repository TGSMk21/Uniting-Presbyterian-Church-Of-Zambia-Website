// "Find the nearest branch to me" when choosing a branch (T42): map points from the API, the
// distances, the nearest branch and the words when the phone can't be found.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FALLBACK_BRANCHES, mapPoint, parseBranches } from "../src/lib/api.js";
import { setLanguage } from "../src/lib/i18n/index.js";
import { byDistance, distanceKm, distanceWords, locationProblem, nearestBranch } from "../src/lib/nearest.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// The API's answer, as the live site gives it (strings with six decimals).
const API = [
  { slug: "kabwata", name: "Kabwata Presbyterian Church", latitude: "-15.433300", longitude: "28.307100" },
  { slug: "chilanga", name: "Chilanga Presbyterian Church", latitude: "-15.558800", longitude: "28.275500" },
  { slug: "matero", name: "Matero Presbyterian Church", latitude: "-15.382200", longitude: "28.262100" },
  { slug: "new-branch", name: "New Branch Presbyterian Church", latitude: null, longitude: null },
  { slug: "zero", name: "Zero Presbyterian Church", latitude: "0", longitude: "0" },
];
// Near Kabwata (Lusaka's Cairo Road is about 3 km north-west of it).
const CAIRO_ROAD = { lat: -15.4167, lng: 28.2833 };

test("the branch list keeps each map point as numbers, and leaves out missing or empty ones", () => {
  const list = parseBranches(API);
  const bySlug = Object.fromEntries(list.map((b) => [b.slug, b]));
  assert.deepEqual(bySlug.kabwata, { slug: "kabwata", name: "Kabwata Presbyterian Church", lat: -15.4333, lng: 28.3071 });
  assert.deepEqual(bySlug["new-branch"], { slug: "new-branch", name: "New Branch Presbyterian Church" });
  assert.deepEqual(bySlug.zero, { slug: "zero", name: "Zero Presbyterian Church" });
  // A cached list (already lat and lng) reads back the same.
  assert.deepEqual(parseBranches(list), list);
  assert.equal(mapPoint({ latitude: "95", longitude: "28" }), null);
  assert.equal(mapPoint({ latitude: "abc", longitude: "28" }), null);
  assert.equal(mapPoint({ latitude: "", longitude: "" }), null);
});

test("the built-in list works without the internet, every branch with a map point", () => {
  assert.equal(FALLBACK_BRANCHES.length, 10);
  for (const b of FALLBACK_BRANCHES) assert.ok(mapPoint(b), b.slug);
  assert.equal(nearestBranch(FALLBACK_BRANCHES, CAIRO_ROAD).slug, "misisi");
  // Kabwe's branch for someone in Kabwe, Livingstone's for someone in Livingstone.
  assert.equal(nearestBranch(FALLBACK_BRANCHES, { lat: -14.45, lng: 28.45 }).slug, "st-columbus-kabwe");
  assert.equal(nearestBranch(FALLBACK_BRANCHES, { lat: -17.85, lng: 25.87 }).slug, "david-livingstone-memorial");
});

test("distances are great-circle kilometres", () => {
  assert.equal(distanceKm(CAIRO_ROAD, CAIRO_ROAD), 0);
  // Lusaka to Livingstone is about 380 km in a straight line.
  const far = distanceKm(CAIRO_ROAD, { lat: -17.8531, lng: 25.8614 });
  assert.ok(far > 360 && far < 400, String(far));
});

test("the list goes nearest first; branches with no map point stay at the end in their order", () => {
  const list = parseBranches(API);
  const sorted = byDistance(list, CAIRO_ROAD);
  assert.deepEqual(sorted.map((b) => b.slug), ["kabwata", "matero", "chilanga", "new-branch", "zero"]);
  assert.ok(sorted[0].km > 2 && sorted[0].km < 5);
  assert.equal(sorted[3].km, null);
  assert.equal(nearestBranch(list, CAIRO_ROAD).slug, "kabwata");
  // No place, or no branch on the map: no nearest branch, never a guess.
  assert.equal(nearestBranch(list, null), null);
  assert.equal(nearestBranch([{ slug: "a", name: "A" }], CAIRO_ROAD), null);
  assert.deepEqual(byDistance(list, null).map((b) => b.slug), list.map((b) => b.slug));
});

test("distances and problems read plainly, in the chosen language", () => {
  setLanguage("en");
  assert.equal(distanceWords(0.4), "Under 1 km away");
  assert.equal(distanceWords(3.4), "About 3 km away");
  assert.equal(distanceWords(null), "");
  assert.match(locationProblem("denied"), /choose yours from the list\.$/);
  assert.match(locationProblem("blocked"), /phone's settings/);
  assert.match(locationProblem("off"), /location is turned off/);
  assert.match(locationProblem("timeout"), /try again/);
  assert.match(locationProblem("something odd"), /try again/);
  for (const reason of ["denied", "blocked", "off", "timeout", "none"]) {
    assert.match(locationProblem(reason), /[.?]$/);
    assert.doesNotMatch(locationProblem(reason), /[—–!]/);
  }
  setLanguage("chewa");
  assert.equal(distanceWords(3.4), "Pafupifupi makilomita 3 kuchokera pano");
  setLanguage("en");
});

test("the first open and the profile page offer the nearest branch; location is only asked then", () => {
  assert.match(read("src/app/welcome.tsx"), /<BranchList [^>]*findNearest \/>/);
  assert.match(read("src/app/profile.tsx"), /<BranchList [^>]*findNearest \/>/);
  const list = read("src/ui/BranchList.tsx");
  assert.match(list, /Find the nearest branch to me/);
  assert.match(list, /onChange\(best\.slug\)/, "the nearest branch is chosen, and can still be changed");
  const config = read("app.config.js");
  assert.match(config, /"android\.permission\.ACCESS_BACKGROUND_LOCATION"/);
  assert.match(config, /isAndroidBackgroundLocationEnabled: false/);
  // The place is never sent: the location module makes no requests.
  assert.doesNotMatch(read("src/platform/location.ts"), /fetch\(|API_BASE/);
});

test("the website's privacy policy says what the app does with your location", () => {
  const page = read("../presbyterian-web/app/(national)/privacy/page.js");
  assert.match(page, /<h2>Finding the nearest branch<\/h2>/);
  assert.match(page, /only while you are using the app/);
  assert.match(page, /never sent to the church or anyone else, and it is not saved/);
});
