// Connecting a branch's YouTube channel from the dashboard (docs/design/STAFF-APP.md, T30).
// The API does the work and keeps Google's permission; this file only has the words and
// where to send people once Google sends them back.
import { isBranchSlug } from "./branchContent.mjs";

// What the API's problem codes mean, in the dashboard's own words. Addresses carry only the
// code, so a link can't put other words on a staff page.
export const YOUTUBE_PROBLEMS = {
  not_set_up: "Connecting YouTube isn't set up yet. The church's Google Cloud project is still to be made.",
  expired: "That sign-in had expired or was already used, so nothing was connected. Please connect again.",
  not_yours: "That sign-in was started by someone else, so nothing was connected. Please connect again.",
  declined: "Permission wasn't given on Google's page, so nothing was connected.",
  no_lasting_permission:
    "Google didn't give lasting permission. Remove UPCZ from your Google account's third-party access, then connect again.",
  no_youtube_permission:
    "The YouTube permission wasn't ticked on Google's page, so nothing was connected. Connect again and tick it.",
  no_channel:
    "That Google account has no YouTube channel. Connect again and choose the branch's channel when Google asks which account to use.",
  google_down: "Google didn't answer, so nothing was connected. Please try again in a few minutes.",
  taken: "That channel is already connected to another branch. Each branch streams to its own channel.",
  not_allowed: "Only the branch's minister or a national admin can connect its YouTube channel.",
  unreachable: "Our server didn't answer, so the channel may not be connected. Please look again in a few minutes.",
  refused: "The channel couldn't be connected. Please try again.",
};

export function youtubeProblem(code) {
  return Object.hasOwn(YOUTUBE_PROBLEMS, code ?? "") ? YOUTUBE_PROBLEMS[code] : null;
}

export function detailsPath(branch) {
  return `/dashboard/content/${branch}/details`;
}

// Google's answer, as it arrives at the return page: only the parts the API needs.
export function googleAnswer(searchParams) {
  const value = (key, max) => {
    const text = searchParams.get(key);
    return typeof text === "string" && text.length <= max ? text : "";
  };
  return { state: value("state", 200), code: value("code", 2000), error: value("error", 100) };
}

// Where the return page sends people, from the API's answer to finishing.
export function afterConnecting(status, data) {
  if (status === 401) return "/dashboard/login";
  const branch = isBranchSlug(data?.branch) ? data.branch : null;
  if (status === 200 && branch) return `${detailsPath(branch)}?youtube=connected#youtube`;
  const code = status === 0 ? "unreachable" : youtubeProblem(data?.code) ? data.code : "refused";
  return branch ? `${detailsPath(branch)}?youtube_problem=${code}#youtube` : `/dashboard/content?youtube_problem=${code}`;
}

// The answer to pressing Connect: Google's sign-in page, or a problem to show.
export function connectOutcome(status, data) {
  if (status === 401) return { signedOut: true };
  if (status === 200 && typeof data?.url === "string" && data.url.startsWith("https://accounts.google.com/")) {
    return { url: data.url };
  }
  if (status === 0) return { error: YOUTUBE_PROBLEMS.unreachable };
  if (status === 403) return { error: YOUTUBE_PROBLEMS.not_allowed };
  return { error: youtubeProblem(data?.code) || YOUTUBE_PROBLEMS.refused };
}

export function connectedSince(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lusaka" });
}
