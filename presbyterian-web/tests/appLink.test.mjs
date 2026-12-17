import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  APP_LINK_PATH, afterSignInPath, appReturnUrl, decodeAppLink, encodeAppLink, fromSearchParams, readAppLink,
} from "../Utilities/appLink.mjs";

const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"; // RFC 7636's example
const state = "s7aW1q2Zk9xYvB3nLpQe";

test("a complete request from the app is read", () => {
  assert.deepEqual(readAppLink({ challenge, state }), { challenge, state });
  assert.deepEqual(fromSearchParams(new URLSearchParams({ challenge, state })), { challenge, state });
});

test("malformed requests are refused", () => {
  assert.equal(readAppLink({ challenge: "short", state }), null);
  assert.equal(readAppLink({ challenge, state: "tiny" }), null);
  assert.equal(readAppLink({ challenge: `${challenge}<`, state }), null);
  assert.equal(readAppLink({ challenge, state: `${state}"onload=` }), null);
  assert.equal(readAppLink({}), null);
  assert.equal(fromSearchParams(new URLSearchParams()), null);
});

test("the request survives sign-in in a cookie", () => {
  const value = encodeAppLink({ challenge, state });
  assert.deepEqual(decodeAppLink(value), { challenge, state });
  assert.equal(decodeAppLink(`${value}.extra`), null);
  assert.equal(decodeAppLink(undefined), null);
});

test("signing in returns to the app's request only when one is waiting", () => {
  const back = new URL(afterSignInPath(encodeAppLink({ challenge, state })), "https://x");
  assert.equal(back.pathname, APP_LINK_PATH);
  assert.deepEqual(fromSearchParams(back.searchParams), { challenge, state });
  assert.equal(afterSignInPath(undefined), "/dashboard");
  assert.equal(afterSignInPath("rubbish"), "/dashboard");
});

test("the pass goes back to the app's own address with its state", () => {
  const url = new URL(appReturnUrl({ pass: "abc_DEF-123", state }));
  assert.equal(url.protocol, "upcz:");
  assert.equal(url.searchParams.get("pass"), "abc_DEF-123");
  assert.equal(url.searchParams.get("state"), state);
});

test("the proxy keeps the request, and every sign-in step returns to it", () => {
  const proxy = readFileSync(new URL("../proxy.js", import.meta.url), "utf8");
  assert.match(proxy, /APP_LINK_COOKIE/);
  const actions = readFileSync(new URL("../app/dashboard/actions.js", import.meta.url), "utf8");
  assert.equal((actions.match(/redirect\(await afterSignIn\(\)\)/g) || []).length, 3);
});

// Changing a cookie in the confirm step re-renders the page and drops the pass
// before the app opens (found in the T27 end-to-end test).
test("confirming changes no cookies, and the page reads the request from its address", () => {
  const confirm = readFileSync(new URL("../app/dashboard/app-link-actions.js", import.meta.url), "utf8");
  assert.doesNotMatch(confirm, /cookies\(/);
  const page = readFileSync(new URL("../app/dashboard/app-link/page.js", import.meta.url), "utf8");
  assert.doesNotMatch(page, /cookies\(/);
});
