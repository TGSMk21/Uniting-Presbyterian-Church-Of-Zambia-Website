// Staff sign-in for the app (docs/design/STAFF-APP.md). The app never takes a password:
// the person signs in on the church's website, which hands back a one-time pass that
// only works with the secret this app made for the sign-in (PKCE).
import { API_BASE } from "./api.js";

export const SITE_URL = String(
  process.env.EXPO_PUBLIC_SITE_URL || "https://uniting-presbyterian-church-of-zamb-navy.vercel.app",
).replace(/\/+$/, "");
export const RETURN_URL = "upcz://staff-sign-in";

// Kept in the phone's secure storage (Android Keystore).
export const REFRESH_KEY = "upcz.staff.refresh";
export const PENDING_KEY = "upcz.staff.pending";
export const ME_KEY = "upcz.staff.me";

const PENDING_LIFETIME_MS = 15 * 60 * 1000;
const EARLY_MS = 30 * 1000;

export const SIGN_IN_FAILED = "Signing in didn't finish. Please try again from You.";
export const OFFLINE = "You're offline. Staff sign-in needs the internet.";
export const SIGNED_OUT = "You've been signed out of staff. Please sign in again.";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? B64[n & 63] : "=";
  }
  return out;
}

export function toBase64url(text) {
  return text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// 48 random bytes make a 64-character verifier; 16 make the state.
export function makeVerifier(randomBytes) {
  return toBase64url(base64(randomBytes(48)));
}

export function makeState(randomBytes) {
  return toBase64url(base64(randomBytes(16)));
}

// sha256Base64 returns the SHA-256 of a string in base64.
export async function challengeFor(verifier, sha256Base64) {
  return toBase64url(await sha256Base64(verifier));
}

export function signInUrl({ challenge, state }, site = SITE_URL) {
  const query = new URLSearchParams({ challenge, state });
  return `${site}/dashboard/app-link?${query}`;
}

export function isReturnUrl(url) {
  return typeof url === "string" && /^upcz:\/\/\/?staff-sign-in(\?|$)/.test(url);
}

// The pass from the website's return address, if it answers this sign-in.
export function readReturn(url, state) {
  if (!isReturnUrl(url)) return null;
  const query = new URLSearchParams(url.slice(url.indexOf("?") + 1));
  const pass = query.get("pass");
  if (!pass || !state || query.get("state") !== state) return null;
  return pass;
}

export function pendingIsFresh(pending, now = Date.now()) {
  return Boolean(
    pending && typeof pending.verifier === "string" && typeof pending.state === "string"
      && typeof pending.at === "number" && now - pending.at < PENDING_LIFETIME_MS,
  );
}

export function deviceName({ brand = "", model = "" } = {}) {
  const make = String(brand).trim();
  const kind = String(model).trim();
  const name = kind.toLowerCase().startsWith(make.toLowerCase()) ? kind : [make, kind].filter(Boolean).join(" ");
  const capitalised = name ? name[0].toUpperCase() + name.slice(1) : "";
  return (capitalised || "Android phone").slice(0, 80);
}

// Seconds since 1970 when an access token expires, or 0.
export function tokenExpiry(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(globalThis.atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "=")));
    return typeof json.exp === "number" ? json.exp : 0;
  } catch {
    return 0;
  }
}

async function call(fetchImpl, url, { method = "GET", body, access, timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = { accept: "application/json" };
    // A photo goes as a form; fetch sets its own content type with the boundary.
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    if (body !== undefined && !isForm) headers["content-type"] = "application/json";
    if (access) headers.authorization = `Bearer ${access}`;
    const res = await fetchImpl(url, {
      method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body), signal: controller.signal,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

// store: { get(key), set(key, value), remove(key) }, all async, holding strings.
export function createStaffClient({ store, fetchImpl = globalThis.fetch?.bind(globalThis), base = API_BASE, now = () => Date.now() }) {
  let access = null;
  let refreshing = null;

  async function keep(data) {
    access = data.access;
    await store.set(REFRESH_KEY, data.refresh);
  }

  async function forget() {
    access = null;
    await store.remove(REFRESH_KEY);
    await store.remove(ME_KEY);
  }

  function accessIsGood() {
    return Boolean(access) && tokenExpiry(access) * 1000 - EARLY_MS > now();
  }

  // "ok", "signed-out" or "offline". One refresh at a time: a refresh secret works once.
  function refresh() {
    if (!refreshing) {
      refreshing = (async () => {
        const secret = await store.get(REFRESH_KEY);
        if (!secret) return "signed-out";
        const { status, data } = await call(fetchImpl, `${base}/app/staff/refresh/`, { method: "POST", body: { refresh: secret } });
        if (status === 200 && data?.access && data?.refresh) {
          await keep(data);
          return "ok";
        }
        if (status === 401) {
          await forget();
          return "signed-out";
        }
        return "offline";
      })().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  async function request(path, options = {}) {
    if (!accessIsGood()) {
      const result = await refresh();
      if (result !== "ok") return { status: result === "signed-out" ? 401 : 0, data: null };
    }
    let answer = await call(fetchImpl, `${base}${path}`, { ...options, access });
    if (answer.status === 401) {
      const result = await refresh();
      if (result !== "ok") return { status: result === "signed-out" ? 401 : 0, data: null };
      answer = await call(fetchImpl, `${base}${path}`, { ...options, access });
    }
    return answer;
  }

  return {
    async hasSession() {
      return Boolean(await store.get(REFRESH_KEY));
    },

    // Remember this sign-in's secret until the website answers, even if the phone closes the app.
    async begin({ verifier, state }) {
      await store.set(PENDING_KEY, JSON.stringify({ verifier, state, at: now() }));
    },

    async pending() {
      try {
        const pending = JSON.parse((await store.get(PENDING_KEY)) || "null");
        return pendingIsFresh(pending, now()) ? pending : null;
      } catch {
        return null;
      }
    },

    // Swap the website's pass for this phone's session. Returns { ok } or { ok: false, error }.
    async finish(url, device) {
      const pending = await this.pending();
      const pass = pending ? readReturn(url, pending.state) : null;
      if (!pass) return { ok: false, error: SIGN_IN_FAILED };
      await store.remove(PENDING_KEY);
      const { status, data } = await call(fetchImpl, `${base}/app/staff/session/`, {
        method: "POST", body: { pass, verifier: pending.verifier, device },
      });
      if (status === 201 && data?.access && data?.refresh) {
        await keep(data);
        return { ok: true };
      }
      return { ok: false, error: status === 0 ? OFFLINE : SIGN_IN_FAILED };
    },

    async cancel() {
      await store.remove(PENDING_KEY);
    },

    request,

    // Who is signed in: { status: "ok", me } | { status: "signed-out" } | { status: "offline", me }.
    async me() {
      const { status, data } = await request("/app/staff/me/");
      if (status === 200 && data) {
        await store.set(ME_KEY, JSON.stringify(data));
        return { status: "ok", me: data };
      }
      if (status === 401 || status === 403) {
        await forget();
        return { status: "signed-out" };
      }
      let cached = null;
      try {
        cached = JSON.parse((await store.get(ME_KEY)) || "null");
      } catch {
        cached = null;
      }
      return { status: "offline", me: cached };
    },

    // Ends the session on the server if it can; always forgets it on the phone.
    async signOut() {
      if (access || (await store.get(REFRESH_KEY))) {
        if (!accessIsGood()) await refresh();
        if (access) await call(fetchImpl, `${base}/app/staff/sign-out/`, { method: "POST", access, timeoutMs: 6000 });
      }
      await forget();
    },
  };
}
