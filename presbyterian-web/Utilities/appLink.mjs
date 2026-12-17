// Signing in to the UPCZ app through the website (docs/design/STAFF-APP.md).
// The app opens /dashboard/app-link with its PKCE challenge and a state value. The
// person signs in here as usual, confirms, and the website hands the app a one-time
// pass on the app's own address. The pass only works with the secret the app kept.

export const APP_LINK_PATH = "/dashboard/app-link";
export const APP_LINK_COOKIE = "upcz_app_link";
export const APP_LINK_MAX_AGE = 10 * 60; // long enough to sign in, two-step code included
export const APP_RETURN = "upcz://staff-sign-in";

const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const STATE = /^[A-Za-z0-9_-]{16,64}$/;

// The app's request, or null if it is missing or malformed.
export function readAppLink({ challenge, state } = {}) {
  if (typeof challenge !== "string" || typeof state !== "string") return null;
  if (!CHALLENGE.test(challenge) || !STATE.test(state)) return null;
  return { challenge, state };
}

export function fromSearchParams(params) {
  if (!params) return null;
  const get = (key) => (typeof params.get === "function" ? params.get(key) : params[key]);
  return readAppLink({ challenge: get("challenge"), state: get("state") });
}

// Kept in a cookie while the person signs in, so the request survives the sign-in pages.
export function encodeAppLink(link) {
  return `${link.challenge}.${link.state}`;
}

export function decodeAppLink(value) {
  if (typeof value !== "string") return null;
  const [challenge, state, extra] = value.split(".");
  if (extra !== undefined) return null;
  return readAppLink({ challenge, state });
}

// Where to go once signed in: back to the app's request if one is waiting. The
// request goes back into the address, so the page keeps it when it re-renders
// after the person confirms (the cookie is gone by then).
export function afterSignInPath(cookieValue) {
  const link = decodeAppLink(cookieValue);
  return link ? `${APP_LINK_PATH}?${new URLSearchParams(link)}` : "/dashboard";
}

// The app's own address, carrying the pass and the state it sent.
export function appReturnUrl({ pass, state }) {
  const query = new URLSearchParams({ pass, state });
  return `${APP_RETURN}?${query}`;
}

export function appLinkCookieOptions({ production }) {
  return { httpOnly: true, secure: production, sameSite: "lax", path: "/dashboard", maxAge: APP_LINK_MAX_AGE };
}
