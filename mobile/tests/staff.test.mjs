// Staff sign-in (docs/design/STAFF-APP.md), against a stand-in for the API that follows
// the backend's rules: a pass works once with its verifier, refresh secrets rotate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  ME_KEY, OFFLINE, PENDING_KEY, REFRESH_KEY, SIGN_IN_FAILED, base64, challengeFor, createStaffClient, deviceName,
  isReturnUrl, makeState, makeVerifier, readReturn, signInUrl, tokenExpiry,
} from "../src/lib/staff.js";

const sha256Base64 = async (text) => createHash("sha256").update(text).digest("base64");
const bytes = (n) => new Uint8Array(randomBytes(n));

function jwt(exp) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "HS256" })}.${part({ exp, app_session: 1 })}.sig`;
}

function memoryStore() {
  const data = new Map();
  return {
    data,
    async get(key) { return data.has(key) ? data.get(key) : null; },
    async set(key, value) { data.set(key, value); },
    async remove(key) { data.delete(key); },
  };
}

// The API: passes, sessions with rotating secrets, me and sign-out.
function fakeApi({ clock }) {
  const passes = new Map(); // pass -> { challenge, used }
  const sessions = []; // { refresh, previous, ended }
  const calls = [];
  let down = false;
  let accessLife = 900;
  const json = (status, body) => ({ status, json: async () => body });
  const live = (auth) => {
    const token = auth?.replace("Bearer ", "");
    return sessions.find((s) => s.access === token && !s.ended && tokenExpiry(token) * 1000 > clock.now);
  };
  async function fetchImpl(url, { method = "GET", headers = {}, body } = {}) {
    const path = new URL(url).pathname;
    calls.push(`${method} ${path}`);
    if (down) throw new Error("offline");
    const data = body ? JSON.parse(body) : {};
    if (path.endsWith("/app/staff/session/")) {
      const found = passes.get(data.pass);
      if (!found || found.used) return json(401, { detail: "Please sign in again." });
      found.used = true;
      const expected = createHash("sha256").update(data.verifier).digest("base64url");
      if (expected !== found.challenge) return json(401, { detail: "Please sign in again." });
      const session = { refresh: `r${sessions.length}-0`, access: jwt(clock.now / 1000 + accessLife), device: data.device, ended: false };
      sessions.push(session);
      return json(201, { access: session.access, refresh: session.refresh, expires_in: accessLife });
    }
    if (path.endsWith("/app/staff/refresh/")) {
      const session = sessions.find((s) => s.refresh === data.refresh && !s.ended);
      if (!session) {
        const stale = sessions.find((s) => s.previous === data.refresh);
        if (stale) stale.ended = true;
        return json(401, { detail: "Please sign in again." });
      }
      session.previous = session.refresh;
      session.refresh = `${session.refresh}+`;
      session.access = jwt(clock.now / 1000 + accessLife);
      return json(200, { access: session.access, refresh: session.refresh, expires_in: accessLife });
    }
    const session = live(headers.authorization);
    if (!session) return json(401, { detail: "Please sign in again." });
    if (path.endsWith("/app/staff/me/")) return json(200, { name: "Mary Banda", role_label: "Content Editor" });
    if (path.endsWith("/app/staff/sign-out/")) {
      session.ended = true;
      return { status: 204, json: async () => { throw new Error("no body"); } };
    }
    return json(404, {});
  }
  return {
    fetchImpl, calls, sessions,
    makePass(challenge) {
      const pass = `p${passes.size}`;
      passes.set(pass, { challenge, used: false });
      return pass;
    },
    setDown(value) { down = value; },
    setAccessLife(seconds) { accessLife = seconds; },
  };
}

function setup() {
  const clock = { now: 1_800_000_000_000 };
  const api = fakeApi({ clock });
  const store = memoryStore();
  const client = createStaffClient({ store, fetchImpl: api.fetchImpl, base: "https://api.test/api", now: () => clock.now });
  return { clock, api, store, client };
}

// The whole hand-off: the app begins, the website makes a pass, the app finishes.
async function signIn({ api, client }) {
  const verifier = makeVerifier(bytes);
  const state = makeState(bytes);
  await client.begin({ verifier, state });
  const pass = api.makePass(await challengeFor(verifier, sha256Base64));
  return client.finish(`upcz://staff-sign-in?pass=${pass}&state=${state}`, "Samsung A15");
}

test("base64 matches Node's", () => {
  for (const n of [0, 1, 2, 3, 16, 31, 48]) {
    const b = bytes(n);
    assert.equal(base64(b), Buffer.from(b).toString("base64"));
  }
});

test("the verifier and state are the right shape, and the challenge is RFC 7636's", async () => {
  const verifier = makeVerifier(bytes);
  assert.match(verifier, /^[A-Za-z0-9_-]{64}$/);
  assert.match(makeState(bytes), /^[A-Za-z0-9_-]{22}$/);
  // RFC 7636 appendix B.
  assert.equal(
    await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", sha256Base64),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});

test("the website address carries the challenge and state", () => {
  const url = new URL(signInUrl({ challenge: "c".repeat(43), state: "s".repeat(22) }, "https://site.test"));
  assert.equal(url.pathname, "/dashboard/app-link");
  assert.equal(url.searchParams.get("challenge"), "c".repeat(43));
  assert.equal(url.searchParams.get("state"), "s".repeat(22));
});

test("only the website's answer to this sign-in is taken", () => {
  assert.equal(readReturn("upcz://staff-sign-in?pass=abc&state=xyz", "xyz"), "abc");
  assert.equal(readReturn("upcz:///staff-sign-in?pass=abc&state=xyz", "xyz"), "abc");
  assert.equal(readReturn("upcz://staff-sign-in?pass=abc&state=other", "xyz"), null);
  assert.equal(readReturn("upcz://elsewhere?pass=abc&state=xyz", "xyz"), null);
  assert.equal(readReturn("upcz://staff-sign-in?state=xyz", "xyz"), null);
  assert.ok(isReturnUrl("upcz://staff-sign-in?pass=a"));
  assert.ok(!isReturnUrl("https://evil.test/staff-sign-in"));
});

test("the phone's name reads well", () => {
  assert.equal(deviceName({ brand: "samsung", model: "SM-A155F" }), "Samsung SM-A155F");
  assert.equal(deviceName({ brand: "TECNO", model: "TECNO KI5k" }), "TECNO KI5k");
  assert.equal(deviceName({}), "Android phone");
});

test("signing in keeps only the refresh secret, in secure storage", async () => {
  const ctx = setup();
  assert.deepEqual(await signIn(ctx), { ok: true });
  assert.ok(ctx.store.data.get(REFRESH_KEY));
  assert.equal(ctx.store.data.has(PENDING_KEY), false);
  assert.equal(ctx.api.sessions[0].device, "Samsung A15");
  const me = await ctx.client.me();
  assert.equal(me.status, "ok");
  assert.equal(me.me.name, "Mary Banda");
  assert.ok(ctx.store.data.get(ME_KEY));
});

test("an answer for another sign-in is refused", async () => {
  const ctx = setup();
  await ctx.client.begin({ verifier: makeVerifier(bytes), state: makeState(bytes) });
  const wrong = await ctx.client.finish("upcz://staff-sign-in?pass=p0&state=someone-elses", "x");
  assert.deepEqual(wrong, { ok: false, error: SIGN_IN_FAILED });
  assert.equal(await ctx.client.hasSession(), false);
});

test("a sign-in left waiting too long is dropped", async () => {
  const ctx = setup();
  await ctx.client.begin({ verifier: makeVerifier(bytes), state: makeState(bytes) });
  assert.ok(await ctx.client.pending());
  ctx.clock.now += 16 * 60 * 1000;
  assert.equal(await ctx.client.pending(), null);
});

test("an expired access token is renewed before the call, once", async () => {
  const ctx = setup();
  await signIn(ctx);
  ctx.clock.now += 20 * 60 * 1000;
  const [a, b] = await Promise.all([ctx.client.me(), ctx.client.me()]);
  assert.equal(a.status, "ok");
  assert.equal(b.status, "ok");
  assert.equal(ctx.api.calls.filter((c) => c.endsWith("/refresh/")).length, 1);
});

test("an access token refused by the server is renewed and the call tried again", async () => {
  const ctx = setup();
  await signIn(ctx);
  ctx.api.sessions[0].access = "changed-on-the-server";
  const me = await ctx.client.me();
  assert.equal(me.status, "ok");
});

test("a session ended elsewhere signs the phone out", async () => {
  const ctx = setup();
  await signIn(ctx);
  ctx.api.sessions[0].ended = true;
  ctx.clock.now += 20 * 60 * 1000;
  assert.deepEqual(await ctx.client.me(), { status: "signed-out" });
  assert.equal(await ctx.client.hasSession(), false);
  assert.equal(ctx.store.data.has(ME_KEY), false);
});

test("offline, the last known staff details are shown and the session kept", async () => {
  const ctx = setup();
  await signIn(ctx);
  await ctx.client.me();
  ctx.api.setDown(true);
  ctx.clock.now += 20 * 60 * 1000;
  const me = await ctx.client.me();
  assert.equal(me.status, "offline");
  assert.equal(me.me.name, "Mary Banda");
  assert.equal(await ctx.client.hasSession(), true);
});

test("offline at sign-in says so", async () => {
  const ctx = setup();
  const verifier = makeVerifier(bytes);
  const state = makeState(bytes);
  await ctx.client.begin({ verifier, state });
  const pass = ctx.api.makePass(await challengeFor(verifier, sha256Base64));
  ctx.api.setDown(true);
  assert.deepEqual(await ctx.client.finish(`upcz://staff-sign-in?pass=${pass}&state=${state}`, "x"), { ok: false, error: OFFLINE });
});

test("signing out ends the session on the server and forgets it here", async () => {
  const ctx = setup();
  await signIn(ctx);
  await ctx.client.signOut();
  assert.equal(ctx.api.sessions[0].ended, true);
  assert.equal(await ctx.client.hasSession(), false);
});

test("signing out offline still forgets the session here", async () => {
  const ctx = setup();
  await signIn(ctx);
  ctx.api.setDown(true);
  await ctx.client.signOut();
  assert.equal(await ctx.client.hasSession(), false);
});
