"use server";

import { revalidatePath } from "next/cache";
import { isBranchSlug } from "@/Utilities/branchContent.mjs";
import { apiError, canSeeGiving, handEnteredBody } from "@/Utilities/giving.mjs";
import { currentStaff, staffRequest } from "../../session";

// Every action checks who is signed in; the API checks again, branch by branch.
async function signedIn({ superuser = false } = {}) {
  const { status, data } = await currentStaff();
  if (status !== 200 || !canSeeGiving(data)) return null;
  if (superuser && !data.is_superuser) return null;
  return data;
}

const refused = { error: "This can't be done from your account, or the page is out of date. Reload the page. If you need access, ask a superuser." };

function branchPath(branch) {
  return `/staff/${encodeURIComponent(branch)}`;
}

function done(branch, message) {
  revalidatePath(`/dashboard/giving/${branch}`);
  revalidatePath("/dashboard/giving");
  return { ok: message };
}

export async function addGift(branch, previousState, formData) {
  if (!isBranchSlug(branch) || !(await signedIn())) return refused;
  const { status, data } = await staffRequest(`${branchPath(branch)}/giving/`, { method: "POST", body: handEnteredBody(formData) });
  if (status !== 201) return { error: apiError(data, status) };
  return done(branch, "Added.");
}

export async function saveNotes(branch, id, notes) {
  if (!isBranchSlug(branch) || !Number.isInteger(id) || !(await signedIn())) return refused;
  const { status, data } = await staffRequest(`${branchPath(branch)}/giving/${id}/`, {
    method: "PATCH", body: { notes: String(notes ?? "").slice(0, 2000) },
  });
  if (status !== 200) return { error: apiError(data, status) };
  return done(branch, "Notes saved.");
}

export async function voidGift(branch, id, reason, code = "") {
  if (!isBranchSlug(branch) || !Number.isInteger(id) || !(await signedIn())) return refused;
  const { status, data } = await staffRequest(`${branchPath(branch)}/giving/${id}/void/`, {
    method: "POST", body: { reason: String(reason ?? ""), code: String(code ?? "") },
  });
  if (status !== 200) return { error: apiError(data, status) };
  return done(branch, "Voided.");
}

export async function releaseGift(branch, id, note, code) {
  if (!isBranchSlug(branch) || !Number.isInteger(id) || !(await signedIn({ superuser: true }))) return refused;
  const { status, data } = await staffRequest(`${branchPath(branch)}/giving/${id}/release/`, {
    method: "POST", body: { note: String(note ?? ""), code: String(code ?? "") },
  });
  if (status !== 200) return { error: apiError(data, status) };
  return done(branch, "Released: the gift now counts as received.");
}

export async function settlePayout(branch, id, outcome, note, code) {
  if (!isBranchSlug(branch) || !Number.isInteger(id) || !(await signedIn({ superuser: true }))) return refused;
  if (outcome !== "paid" && outcome !== "failed") return { error: "Choose paid or failed." };
  const { status, data } = await staffRequest(`${branchPath(branch)}/payouts/${id}/settle/`, {
    method: "POST", body: { outcome, note: String(note ?? ""), code: String(code ?? "") },
  });
  if (status !== 200) return { error: apiError(data, status) };
  return done(branch, outcome === "paid" ? "Marked paid." : "Marked failed: its gifts go in the next payout.");
}

export async function setPayouts(on, code = "") {
  if (!(await signedIn({ superuser: true }))) return refused;
  const { status, data } = await staffRequest("/staff-giving-overview/", {
    method: "POST", body: on ? { payouts_on: true, code: String(code ?? "") } : { payouts_on: false },
  });
  if (status !== 200) return { error: apiError(data, status) };
  revalidatePath("/dashboard/giving");
  return { ok: on ? "Payouts are on." : "Payouts are off. Nothing will be sent until they're turned on again." };
}

export async function clearNotices() {
  if (!(await signedIn())) return refused;
  await staffRequest("/staff-giving-notices/", { method: "POST", body: {} });
  revalidatePath("/dashboard/giving", "layout");
  return { ok: "Marked as read." };
}

export async function saveWallet(previousState, formData) {
  if (!(await signedIn({ superuser: true }))) return refused;
  const id = String(formData.get("id") ?? "");
  const get = (name) => String(formData.get(name) ?? "").trim();
  const body = {
    number: get("number"),
    name_on_wallet: get("name_on_wallet"),
    payouts_paused: formData.get("payouts_paused") === "on",
    code: get("code"),
  };
  if (get("daily_limit")) body.daily_limit = get("daily_limit");
  if (!id) body.branch = get("branch");
  if (id && !/^\d+$/.test(id)) return refused;
  const { status, data } = id
    ? await staffRequest(`/staff-giving-wallets/${id}/`, { method: "PATCH", body })
    : await staffRequest("/staff-giving-wallets/", { method: "POST", body });
  if (status !== 200 && status !== 201) return { error: apiError(data, status) };
  revalidatePath("/dashboard/wallets");
  revalidatePath("/dashboard/giving");
  return { ok: id ? "Saved." : "Added. It gets a K1 check, and payouts start after 24 hours." };
}
