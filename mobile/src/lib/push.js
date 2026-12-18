// Messages from the church's server to this phone (docs/tasks/T35-push-notifications.md): what
// the member turned on, when to tell the server again, and where tapping a message goes. The
// phone's side is in src/platform/push.ts, the state in src/state/push.tsx.
import { isPostScope } from "./socialPosts.js";

export const PUSH_KEY = "upcz.push";
export const PUSH_SENT_KEY = "upcz.pushSent";
// The server is told again at most once a day when nothing has changed, so it knows the phone is
// still in use.
export const RESEND_AFTER_MS = 24 * 60 * 60 * 1000;
const SLUG = /^[a-z0-9-]{1,100}$/;
const ID = /^\d{1,10}$/;

export function emptyChoice() {
  return { live: false, notices: false, card: "" };
}

// What was saved on the phone, made safe: two switches, and the answer to Today's card.
export function cleanChoice(raw) {
  const card = raw?.card === "on" || raw?.card === "later" ? raw.card : "";
  return { live: raw?.live === true, notices: raw?.notices === true, card };
}

// What the server is told: this phone's address, its branch and the two switches.
export function registration({ token, branch, choice, staff }) {
  const slug = SLUG.test(branch ?? "") ? branch : "";
  return {
    token,
    branch: slug,
    live: Boolean(slug && choice?.live),
    notices: Boolean(slug && choice?.notices),
    staff: Boolean(staff),
  };
}

// Whether the server needs telling: something changed, or a day has passed. A phone with nothing
// turned on, not signed in as staff and never registered isn't sent at all.
export function needsSending(last, next, now = Date.now()) {
  if (!next?.token) return false;
  const wants = next.live || next.notices || next.staff;
  if (!last) return wants;
  const same = last.token === next.token && last.branch === next.branch && last.live === next.live
    && last.notices === next.notices && last.staff === next.staff;
  if (!same) return true;
  return wants && !(now - Number(last.at || 0) < RESEND_AFTER_MS);
}

// Where tapping a message from the server goes. A staff message about one post (postId) is opened
// by the post reminders' own handler while the app is running; `cold` covers the app being
// started by the tap.
export function routeForPush(data, { cold = false } = {}) {
  if (!data || typeof data !== "object") return null;
  if (data.open === "live" && SLUG.test(String(data.branch ?? ""))) return { pathname: "/" };
  if (data.open === "notice" && ID.test(String(data.id ?? ""))) {
    return { pathname: "/notices", params: { open: String(data.id) } };
  }
  if (data.open === "posts" && isPostScope(data.scope)) return { pathname: "/staff/posts", params: { scope: data.scope } };
  if (cold && ID.test(String(data.postId ?? "")) && isPostScope(data.scope)) {
    return { pathname: "/staff/post", params: { scope: data.scope, id: String(data.postId) } };
  }
  return null;
}

// The words under the "From your branch" group in You.
export function pushNote({ available, permission, failed }) {
  if (!available) {
    return "This version of the app can't receive messages from your branch yet. They come with an update of the app.";
  }
  if (permission === "denied") {
    return "Notifications are turned off for UPCZ in your phone's settings. Allow them there to get these messages.";
  }
  if (failed) return "We couldn't reach the church's server. Your choice is saved here and is sent next time.";
  return "Only this phone's notification address, your branch and these two choices are sent to the church's server.";
}

// Today's one-time card: shown until answered, only where it can work, and only while both
// switches are off.
export function showInvite({ choice, available, permission, branch }) {
  return Boolean(
    available && branch && permission !== "denied" && !choice?.card && !choice?.live && !choice?.notices,
  );
}
