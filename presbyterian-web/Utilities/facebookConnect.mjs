// Connecting a branch's Facebook page, and posts Facebook posts by itself (docs/design/SOCIAL.md,
// stage 2, T34). The API does the work and keeps the page's permission; this file only has the
// words and where to send people once Facebook sends them back.
import { isPostScope, whenText } from "./socialPosts.mjs";

// What the API's problem codes mean, in the dashboard's own words. Addresses carry only the
// code, so a link can't put other words on a staff page.
export const FACEBOOK_PROBLEMS = {
  not_set_up: "Posting to Facebook isn't set up yet. The church's Meta app is still to be made and approved.",
  expired: "That sign-in had expired or was already used, so nothing was connected. Please connect again.",
  not_yours: "That sign-in was started by someone else, so nothing was connected. Please connect again.",
  declined: "Permission wasn't given on Facebook's page, so nothing was connected.",
  missing_permission:
    "Some permissions were switched off on Facebook's page, so nothing was connected. Connect again and leave them all switched on.",
  no_pages:
    "That Facebook account can't post to any page. Sign in with an account that is an admin or editor of the branch's page, and choose that page when Facebook asks.",
  facebook_down: "Facebook didn't answer, so nothing was connected. Please try again in a few minutes.",
  taken: "That page is already connected to another branch. Each branch posts to its own page.",
  not_allowed: "Only the branch's minister or a national admin can connect its Facebook page.",
  still_there:
    "Facebook didn't answer, so the posts planned there couldn't be taken back. Nothing was changed. Please try again in a few minutes.",
  unreachable: "Our server didn't answer, so the page may not be connected. Please look again in a few minutes.",
  refused: "The page couldn't be connected. Please try again.",
};

// The httpOnly cookie that carries the key for choosing a page, so it never sits in an address.
export const CHOICE_COOKIE = "upcz_facebook_choice";
export const CHOICE_PATH = "/dashboard/facebook";
export const CHOICE_SECONDS = 15 * 60;
export const DIALOG_PREFIX = "https://www.facebook.com/";

export function facebookProblem(code) {
  return Object.hasOwn(FACEBOOK_PROBLEMS, code ?? "") ? FACEBOOK_PROBLEMS[code] : null;
}

export function socialPath(scope) {
  return `/dashboard/social/${scope}`;
}

export function isChoiceKey(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{20,200}$/.test(value);
}

export function isPageId(value) {
  return typeof value === "string" && /^\d{1,40}$/.test(value);
}

// Facebook's answer, as it arrives at the return page: only the parts the API needs.
export function facebookAnswer(searchParams) {
  const value = (key, max) => {
    const text = searchParams.get(key);
    return typeof text === "string" && text.length <= max ? text : "";
  };
  return { state: value("state", 200), code: value("code", 2000), error: value("error", 100) };
}

// Where the return page sends people, from the API's answer to finishing: { path, choose }.
// `choose` is the key for choosing a page, kept in a cookie by the return page.
export function afterConnecting(status, data) {
  if (status === 401) return { path: "/dashboard/login" };
  const scope = isPostScope(data?.scope) ? data.scope : null;
  if (status === 200 && scope && isChoiceKey(data?.choose)) return { path: `${CHOICE_PATH}/choose`, choose: data.choose };
  if (status === 200 && scope) return { path: `${socialPath(scope)}?facebook=connected#facebook` };
  const code = status === 0 ? "unreachable" : facebookProblem(data?.code) ? data.code : "refused";
  return { path: scope ? `${socialPath(scope)}?facebook_problem=${code}#facebook` : `/dashboard/social?facebook_problem=${code}` };
}

// The answer to pressing Connect: Facebook's sign-in page, or a problem to show.
export function connectOutcome(status, data) {
  if (status === 401) return { signedOut: true };
  if (status === 200 && typeof data?.url === "string" && data.url.startsWith(DIALOG_PREFIX)) return { url: data.url };
  if (status === 0) return { error: FACEBOOK_PROBLEMS.unreachable };
  if (status === 403) return { error: FACEBOOK_PROBLEMS.not_allowed };
  return { error: facebookProblem(data?.code) || FACEBOOK_PROBLEMS.refused };
}

// The answer to choosing a page, or disconnecting: a problem's words, from its code.
export function problemOf(status, data) {
  if (status === 0) return FACEBOOK_PROBLEMS.unreachable;
  if (status === 403) return facebookProblem(data?.code) || FACEBOOK_PROBLEMS.not_allowed;
  return facebookProblem(data?.code) || (typeof data?.detail === "string" && /[.?]$/.test(data.detail) ? data.detail : FACEBOOK_PROBLEMS.refused);
}

// How a post stands with Facebook, for its page: { tone, text, url } or null.
export function facebookLine(post) {
  if (!post) return null;
  if (post.facebook_state === "published") {
    const url = typeof post.facebook_url === "string" && post.facebook_url.startsWith("https://") ? post.facebook_url : "";
    return { tone: "success", text: "Facebook posted it by itself.", url };
  }
  if (post.facebook_state === "scheduled") {
    return { tone: "success", text: `Facebook posts it by itself on ${whenText(post.planned_for)}. Nothing to do on Facebook.`, url: "" };
  }
  if (post.facebook_problem) return { tone: "warning", text: post.facebook_problem, url: "" };
  if (post.facebook_by_itself && post.status === "approved" && post.facebook_text && !post.posted_facebook_at) {
    return {
      tone: "muted",
      text: post.planned_for
        ? "Facebook gets it nearer the time and posts it by itself."
        : "Give it a day and time and Facebook posts it by itself.",
      url: "",
    };
  }
  return null;
}

// Whether staff mark the Facebook posting by hand: not while Facebook has it.
export function marksFacebookByHand(post) {
  return !(post?.facebook_state === "scheduled" || post?.facebook_state === "published");
}

// A data deletion request's confirmation code, as the API makes them (20 hex characters).
export function isDeletionCode(value) {
  return typeof value === "string" && /^[0-9a-f]{20}$/.test(value);
}
