// Messages from the church's server to this phone (docs/tasks/T35-push-notifications.md): what
// the member turned on, when to tell the server again, and where tapping a message goes. The
// phone's side is in src/platform/push.ts, the state in src/state/push.tsx.
import { t } from "./i18n/index.js";
import { isPostScope } from "./socialPosts.js";
import { workspaceRoute } from "./workspace.js";

export const PUSH_KEY = "upcz.push";
export const PUSH_SENT_KEY = "upcz.pushSent";
// The server is told again at most once a day when nothing has changed, so it knows the phone is
// still in use.
export const RESEND_AFTER_MS = 24 * 60 * 60 * 1000;
const SLUG = /^[a-z0-9-]{1,100}$/;
const ID = /^\d{1,10}$/;
const DASHBOARD = /^\/dashboard(\/[A-Za-z0-9/_\-?=&#.]*)?$/;

// What a member can turn on: a live service, the day's message and verse, new events, notices.
export const SWITCHES = ["live", "daily", "events", "notices"];

// `asked`: the phone's permission was asked for once, at the start, and every switch set from
// the answer. After that only the switches in You change them.
export function emptyChoice() {
  return { live: false, daily: false, events: false, notices: false, asked: false };
}

// What was saved on the phone, made safe.
export function cleanChoice(raw) {
  const choice = emptyChoice();
  for (const name of SWITCHES) choice[name] = raw?.[name] === true;
  choice.asked = raw?.asked === true;
  return choice;
}

// Every switch on, or every switch off, after the question at the start.
export function answeredChoice(allowed) {
  const choice = emptyChoice();
  for (const name of SWITCHES) choice[name] = Boolean(allowed);
  choice.asked = true;
  return choice;
}

// Whether to ask now: once, where the phone can receive messages, once the member has a branch.
// A phone that already allows notifications isn't asked again; its switches are just turned on.
export function shouldAsk({ choice, available, branch }) {
  return Boolean(available && branch && !choice?.asked);
}

// What the server is told: this phone's address, its branch and the four switches.
export function registration({ token, branch, choice, staff }) {
  const slug = SLUG.test(branch ?? "") ? branch : "";
  const on = (name) => Boolean(slug && choice?.[name]);
  return {
    token, branch: slug, live: on("live"), daily: on("daily"), events: on("events"), notices: on("notices"),
    staff: Boolean(staff),
  };
}

// Whether the server needs telling: something changed, or a day has passed. A phone with nothing
// turned on, not signed in as staff and never registered isn't sent at all.
export function needsSending(last, next, now = Date.now()) {
  if (!next?.token) return false;
  const wants = SWITCHES.some((name) => next[name]) || next.staff;
  if (!last) return wants;
  const same = last.token === next.token && last.branch === next.branch && last.staff === next.staff
    && SWITCHES.every((name) => Boolean(last[name]) === Boolean(next[name]));
  if (!same) return true;
  return wants && !(now - Number(last.at || 0) < RESEND_AFTER_MS);
}

// Where tapping a message from the server goes: a page in the app, or `external` for a page on
// the website's dashboard. Meetings, work to prepare and documents open in the app (T40); giving
// and the rest of the dashboard open on the website. A staff
// message about one post (postId) is opened by the post reminders' own handler while the app is
// running; `cold` covers the app being started by the tap.
export function routeForPush(data, { cold = false, site = "" } = {}) {
  if (!data || typeof data !== "object") return null;
  const id = String(data.id ?? "");
  if (data.open === "live" && SLUG.test(String(data.branch ?? ""))) return { pathname: "/" };
  if (data.open === "notice" && ID.test(id)) return { pathname: "/notices", params: { open: id } };
  if (data.open === "message" && ID.test(id)) return { pathname: "/message/[id]", params: { id } };
  if (data.open === "event" && ID.test(id)) return { pathname: "/event/[id]", params: { id } };
  if (data.open === "messages" && SLUG.test(String(data.scope ?? ""))) {
    return { pathname: "/staff/messages", params: { branch: String(data.scope) } };
  }
  if (data.open === "posts" && isPostScope(data.scope)) return { pathname: "/staff/posts", params: { scope: data.scope } };
  if (data.open === "dashboard") {
    const inApp = workspaceRoute(data.link);
    if (inApp) return inApp;
  }
  if (data.open === "dashboard" && site && DASHBOARD.test(String(data.link ?? "")) && !String(data.link).includes("//")) {
    return { external: `${site}${data.link}` };
  }
  if (cold && ID.test(String(data.postId ?? "")) && isPostScope(data.scope)) {
    return { pathname: "/staff/post", params: { scope: data.scope, id: String(data.postId) } };
  }
  return null;
}

// The words under the notifications group in You.
export function pushNote({ available, permission, failed }) {
  if (!available) {
    return t("This version of the app can't receive messages from your branch yet. They come with an update of the app.");
  }
  if (permission === "denied") {
    return t("Notifications are turned off for UPCZ in your phone's settings. Allow them there to get these messages.");
  }
  if (failed) return t("We couldn't reach the church's server. Your choices are saved here and are sent next time.");
  return t("Only this phone's notification address, your branch and these choices are sent to the church's server.");
}
