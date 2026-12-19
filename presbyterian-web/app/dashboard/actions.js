"use server";

import { updateTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { APP_LINK_COOKIE, afterSignInPath } from "@/Utilities/appLink.mjs";
import { staffFetch } from "@/Services/staffApi";
import {
  ACCESS_COOKIE,
  CHALLENGE_COOKIE,
  CHALLENGE_MAX_AGE,
  REFRESH_COOKIE,
  cookieOptions,
  loginFailureMessage,
} from "@/Utilities/staffSession.mjs";
import { imageFailure, imageSpec } from "@/Utilities/imageUpload.mjs";
import { NATIONAL, branchTag, contentTag, fieldsFromForm, pageSchema, scopeKind } from "@/Utilities/pageContent.mjs";
import { staffRequest } from "./session";
import { saveTokens } from "./tokens";
import { trouble } from "@/Utilities/problems.mjs";
import { TWO_STEP_COOKIE, codeFailureMessage, currentWay, readTwoStep, twoStepInfo } from "@/Utilities/twoStep.mjs";

// The API re-saves the photo and sends it to storage, and may be waking from sleep.
const UPLOAD_TIMEOUT_MS = 45000;

async function forwardedFor() {
  return (await headers()).get("x-forwarded-for");
}


async function clearTokens() {
  const store = await cookies();
  store.delete({ name: ACCESS_COOKIE, path: "/dashboard" });
  store.delete({ name: REFRESH_COOKIE, path: "/dashboard" });
  store.delete({ name: CHALLENGE_COOKIE, path: "/dashboard" });
  store.delete({ name: TWO_STEP_COOKIE, path: "/dashboard" });
}

async function endChallenge() {
  const store = await cookies();
  store.delete({ name: CHALLENGE_COOKIE, path: "/dashboard" });
  store.delete({ name: TWO_STEP_COOKIE, path: "/dashboard" });
}

async function saveTwoStep(info) {
  const production = process.env.NODE_ENV === "production";
  (await cookies()).set(TWO_STEP_COOKIE, JSON.stringify(info), cookieOptions({ maxAge: CHALLENGE_MAX_AGE, production }));
}

// The challenge from the password step, or back to the start if it's gone.
async function challengeOrStart() {
  const store = await cookies();
  const challenge = store.get(CHALLENGE_COOKIE)?.value;
  const info = readTwoStep(store.get(TWO_STEP_COOKIE)?.value);
  if (!challenge || !info) redirect("/dashboard/login");
  return { challenge, info };
}

async function signedIn(data) {
  await endChallenge();
  await saveTokens(data);
  redirect(await afterSignIn());
}

// Email a code for the second step. Returns { sent, error }.
async function emailCode(challenge) {
  const { status, data } = await staffFetch("/auth/login/email-code/", {
    method: "POST",
    body: { challenge },
    forwardedFor: await forwardedFor(),
  });
  if (status === 200) return { sent: true, error: null };
  if (status === 401 && data?.detail === "Please sign in again.") {
    await endChallenge();
    redirect("/dashboard/login");
  }
  if (status === 429 || status === 503 || status === 401) {
    return { sent: false, error: typeof data?.detail === "string" ? data.detail : codeFailureMessage(status, "email") };
  }
  return { sent: false, error: trouble("The code couldn't be emailed just now. Please try again in a moment, or use another way.", status, data) };
}

// Back to the app's sign-in if one is waiting (docs/design/STAFF-APP.md), else the overview.
// The cookie has done its job once the request is back in the address.
async function afterSignIn() {
  const store = await cookies();
  const path = afterSignInPath(store.get(APP_LINK_COOKIE)?.value);
  store.delete({ name: APP_LINK_COOKIE, path: "/dashboard" });
  return path;
}

export async function signIn(previousState, formData) {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  if (!username || !password) return { error: "Please enter your username and password." };

  const { status, data } = await staffFetch("/auth/login/", {
    method: "POST",
    body: { username, password },
    forwardedFor: await forwardedFor(),
  });
  if (status === 200 && data?.two_factor_required && data?.challenge) {
    const production = process.env.NODE_ENV === "production";
    (await cookies()).set(CHALLENGE_COOKIE, data.challenge, cookieOptions({ maxAge: CHALLENGE_MAX_AGE, production }));
    const info = twoStepInfo(data);
    // A code by email is on its way before the next page opens. If it couldn't be
    // sent, that page offers to send it again.
    if (info.methods[0] === "email") info.sent = (await emailCode(data.challenge)).sent;
    await saveTwoStep(info);
    redirect("/dashboard/login/verify");
  }
  if (status !== 200 || !data?.access || !data?.refresh) {
    return { error: loginFailureMessage(status) };
  }
  await saveTokens(data);
  redirect(await afterSignIn());
}

export async function verifyCode(previousState, formData) {
  const { challenge, info } = await challengeOrStart();
  const way = currentWay(info, String(formData.get("way") || ""));
  const code = String(formData.get("code") || "").trim();
  if (!code) return { error: "Please enter your code." };

  const { status, data } = await staffFetch("/auth/login/verify/", {
    method: "POST",
    body: { challenge, code, method: way === "email" ? "email" : "" },
    forwardedFor: await forwardedFor(),
  });
  if (status === 200 && data?.access && data?.refresh) await signedIn(data);
  if (status === 401 && data?.detail === "Please sign in again.") {
    await endChallenge();
    redirect("/dashboard/login");
  }
  if (status === 429 && data?.wait === true && typeof data.detail === "string") return { error: data.detail };
  return { error: codeFailureMessage(status, way) };
}

// "Send a new code" on the email step.
export async function sendEmailCode() {
  const { challenge, info } = await challengeOrStart();
  const result = await emailCode(challenge);
  if (result.sent) await saveTwoStep({ ...info, sent: true });
  // A refused "send a new code" leaves the earlier code, and its box, in place.
  return { ...result, sent: result.sent || info.sent, notice: result.sent ? "A new code is on its way." : null };
}

// What the browser needs to ask for a passkey: { options } or { error }.
export async function passkeySignInOptions() {
  const { challenge } = await challengeOrStart();
  const { status, data } = await staffFetch("/auth/login/passkey/options/", {
    method: "POST",
    body: { challenge },
    forwardedFor: await forwardedFor(),
  });
  if (status === 200 && data?.options) return { options: data.options, error: null };
  if (status === 401 && data?.detail === "Please sign in again.") {
    await endChallenge();
    redirect("/dashboard/login");
  }
  return { options: null, error: codeFailureMessage(status === 401 ? 500 : status, "passkey") };
}

export async function signInWithPasskey(credential) {
  const { challenge } = await challengeOrStart();
  const { status, data } = await staffFetch("/auth/login/passkey/", {
    method: "POST",
    body: { challenge, credential },
    forwardedFor: await forwardedFor(),
  });
  if (status === 200 && data?.access && data?.refresh) await signedIn(data);
  if (status === 401 && data?.detail === "Please sign in again.") {
    await endChallenge();
    redirect("/dashboard/login");
  }
  if (status === 401) return { error: "That passkey couldn't be checked. Please try again, or use another way." };
  return { error: codeFailureMessage(status, "passkey") };
}

export async function confirmTwoFactor(previousState, formData) {
  const code = String(formData.get("code") || "").trim();
  if (!code) return { error: "Please enter the code from your app.", recoveryCodes: null };

  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  const { status, data } = await staffFetch("/auth/two-factor/confirm/", {
    method: "POST",
    body: { code },
    access,
    forwardedFor: await forwardedFor(),
  });
  if (status === 200 && data?.access && data?.refresh) {
    await saveTokens(data);
    // Stay on this page: the recovery codes are only available now.
    return { error: null, recoveryCodes: data.recovery_codes };
  }
  if (status === 409) redirect("/dashboard/two-factor");
  if (status === 401 || status === 403) redirect("/dashboard/login");
  if (status === 400) return { error: "That code isn't right. Please try the newest one.", recoveryCodes: null };
  return { error: trouble("Two-step login couldn't be turned on right now. Please try again in a moment.", status, data), recoveryCodes: null };
}

export async function savePageContent(scope, page, previousState, formData) {
  const kind = scopeKind(scope);
  if (!pageSchema[kind][page]) return { saved: false, error: "This page can't be edited from this address. Go back to the list of pages and choose it again.", fields: {} };

  // Sent back when the save is refused, so the boxes keep what was typed.
  const typed = fieldsFromForm(kind, page, formData);
  const { status, data } = await staffRequest(
    `/page-content/${encodeURIComponent(scope)}/${encodeURIComponent(page)}/`,
    { method: "PUT", body: { fields: typed } },
  );

  if (status === 200) {
    // Show the change on the public site straight away.
    updateTag(contentTag(scope));
    if (scope !== NATIONAL) updateTag(branchTag(scope));
    return { saved: true, error: null, fields: {} };
  }
  if (status === 401) redirect("/dashboard/login");
  if (status === 400 && data?.fields) return { saved: false, error: null, fields: data.fields, values: typed };
  if (status === 403) return { saved: false, error: "You can't edit this page.", fields: {}, values: typed };
  return {
    saved: false,
    error: trouble("Your changes couldn't be saved right now. Please try again in a moment.", status, data),
    fields: {},
    values: typed,
  };
}

function imagePath(scope, page, key) {
  return `/page-content/${encodeURIComponent(scope)}/${encodeURIComponent(page)}/images/${encodeURIComponent(key)}/`;
}

function imageOutcome(scope, { status, data }) {
  if (status !== 200) return imageFailure(status, data);
  // Show the change on the public site straight away.
  updateTag(contentTag(scope));
  if (scope !== NATIONAL) updateTag(branchTag(scope));
  return { url: data.url };
}

export async function uploadPageImage(scope, page, key, formData) {
  const file = formData.get("image");
  if (!imageSpec(scopeKind(scope), page, key) || !(file instanceof File)) return imageFailure(0);

  const upload = new FormData();
  upload.append("image", file);
  return imageOutcome(
    scope,
    await staffRequest(imagePath(scope, page, key), { method: "POST", formData: upload, timeoutMs: UPLOAD_TIMEOUT_MS }),
  );
}

export async function removePageImage(scope, page, key) {
  if (!imageSpec(scopeKind(scope), page, key)) return imageFailure(0);
  return imageOutcome(scope, await staffRequest(imagePath(scope, page, key), { method: "DELETE" }));
}

export async function signOut() {
  const refresh = (await cookies()).get(REFRESH_COOKIE)?.value;
  if (refresh) {
    // End the session on the server too. Sign out here regardless of the answer.
    await staffFetch("/auth/logout/", {
      method: "POST",
      body: { refresh },
      forwardedFor: await forwardedFor(),
    });
  }
  await clearTokens();
  redirect("/dashboard/login");
}

export async function changePassword(previousState, formData) {
  const current = String(formData.get("current") || "");
  const next = String(formData.get("new") || "");
  const confirm = String(formData.get("confirm") || "");
  if (!current || !next || !confirm) return { error: "Please fill in all three fields." };
  if (next !== confirm) return { error: "The new passwords don't match." };

  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  const { status, data } = await staffFetch("/auth/password/change/", {
    method: "POST",
    body: { current_password: current, new_password: next },
    access,
    forwardedFor: await forwardedFor(),
  });

  if (status === 200 && data?.access && data?.refresh) {
    await saveTokens(data);
    redirect(await afterSignIn());
  }
  if (status === 401 || status === 403) redirect("/dashboard/login");
  if (status === 400 && data) {
    const messages = [...(data.current_password || []), ...(data.new_password || [])];
    if (messages.length) return { error: messages.join(" ") };
  }
  return { error: trouble("Your password couldn't be changed right now. Please try again in a few minutes.", status, data) };
}
