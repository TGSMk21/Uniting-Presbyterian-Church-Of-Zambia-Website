"use server";

import { redirect } from "next/navigation";
import { trouble } from "@/Utilities/problems.mjs";
import { WAYS, cleanPasskeyName } from "@/Utilities/twoStep.mjs";
import { staffRequest } from "./session";
import { saveTokens } from "./tokens";

// Each returns { status, error, notice, codes }: the person's two-step settings as
// they now are (or null if unchanged), and what to tell them.

function firstMessage(data, fields) {
  for (const field of fields) {
    const value = data?.[field];
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
    if (typeof value === "string") return value;
  }
  return null;
}

async function call(path, { method = "POST", body, failure, fields = ["password", "on", "preferred", "detail"] }) {
  const { status, data } = await staffRequest(path, { method, body });
  if (status === 401) redirect("/dashboard/login");
  if (status >= 200 && status < 300) {
    if (data?.access && data?.refresh) await saveTokens(data);
    return { status: data, error: null, codes: Array.isArray(data?.recovery_codes) ? data.recovery_codes : null };
  }
  if ((status === 400 || status === 404 || status === 409) && firstMessage(data, fields)) {
    return { status: null, error: firstMessage(data, fields), codes: null };
  }
  return { status: null, error: trouble(failure, status, data), codes: null };
}

function password(value) {
  return String(value ?? "");
}

export async function choosePreferred(way) {
  if (!WAYS.includes(way)) return { status: null, error: "Choose a code by email, a passkey or the authenticator app.", codes: null };
  const result = await call("/auth/two-step/", { method: "PATCH", body: { preferred: way }, failure: "That couldn't be saved just now. Please try again in a moment." });
  return { ...result, notice: result.error ? null : "Saved." };
}

export async function setEmailCodes(on, typedPassword) {
  const body = on ? { on: true } : { on: false, password: password(typedPassword) };
  const result = await call("/auth/two-step/email/", { body, failure: "Codes by email couldn't be changed just now. Please try again in a moment." });
  return { ...result, notice: result.error ? null : on ? "Codes by email are on." : "Codes by email are off." };
}

export async function sendTestCode() {
  const { status, data } = await staffRequest("/auth/two-step/email/test/", { method: "POST" });
  if (status === 401) redirect("/dashboard/login");
  if (status === 200) return { status: null, error: null, codes: null, notice: `A code is on its way to ${data?.email_hint || "your email"}. You don't need to enter it: it only shows the email arrives.` };
  if ((status === 400 || status === 429 || status === 503) && firstMessage(data, ["on", "detail"])) {
    return { status: null, error: firstMessage(data, ["on", "detail"]), codes: null, notice: null };
  }
  return { status: null, error: trouble("The test code couldn't be sent just now. Please try again in a moment.", status, data), codes: null, notice: null };
}

export async function removeApp(typedPassword) {
  const result = await call("/auth/two-step/app/remove/", { body: { password: password(typedPassword) }, failure: "The authenticator app couldn't be removed just now. Please try again in a moment." });
  return { ...result, notice: result.error ? null : "The authenticator app is removed." };
}

export async function passkeyAddOptions() {
  const { status, data } = await staffRequest("/auth/two-step/passkeys/options/", { method: "POST" });
  if (status === 401) redirect("/dashboard/login");
  if (status === 200 && data?.options) return { options: data.options, error: null };
  if (status === 400 && typeof data?.detail === "string") return { options: null, error: data.detail };
  return { options: null, error: trouble("A passkey can't be added just now. Please try again in a moment.", status, data) };
}

export async function addPasskey(credential, name) {
  const result = await call("/auth/two-step/passkeys/", {
    body: { credential, name: cleanPasskeyName(name) },
    failure: "The passkey couldn't be added just now. Please try again in a moment.",
    fields: ["detail"],
  });
  return { ...result, notice: result.error ? null : "The passkey is added." };
}

export async function removePasskey(id, typedPassword) {
  const result = await call(`/auth/two-step/passkeys/${encodeURIComponent(Number(id))}/`, {
    method: "DELETE", body: { password: password(typedPassword) },
    failure: "The passkey couldn't be removed just now. Please try again in a moment.",
  });
  return { ...result, notice: result.error ? null : "The passkey is removed." };
}

export async function makeRecoveryCodes(typedPassword) {
  const result = await call("/auth/two-step/recovery-codes/", { body: { password: password(typedPassword) }, failure: "New recovery codes couldn't be made just now. Please try again in a moment." });
  return { ...result, notice: null };
}
