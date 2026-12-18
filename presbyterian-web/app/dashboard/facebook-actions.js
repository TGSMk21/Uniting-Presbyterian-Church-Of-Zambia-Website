"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isPostScope } from "@/Utilities/socialPosts.mjs";
import {
  CHOICE_COOKIE, CHOICE_PATH, FACEBOOK_PROBLEMS, connectOutcome, isChoiceKey, isPageId, problemOf, socialPath,
} from "@/Utilities/facebookConnect.mjs";
import { staffRequest } from "./session";

// Connecting a branch's Facebook page (docs/design/SOCIAL.md, T34). The API checks who may.

export async function connectFacebook(scope) {
  if (!isPostScope(scope)) return { error: FACEBOOK_PROBLEMS.refused };
  const { status, data } = await staffRequest(`/staff/${encodeURIComponent(scope)}/facebook/connect/`, { method: "POST" });
  const outcome = connectOutcome(status, data);
  if (outcome.signedOut) redirect("/dashboard/login");
  // Off to Facebook's sign-in page; Facebook sends them back to /dashboard/facebook/connected.
  if (outcome.url) redirect(outcome.url);
  return { error: outcome.error };
}

export async function disconnectFacebook(scope) {
  if (!isPostScope(scope)) return { error: FACEBOOK_PROBLEMS.refused };
  const { status, data } = await staffRequest(`/staff/${encodeURIComponent(scope)}/facebook/disconnect/`, { method: "POST" });
  if (status === 401) redirect("/dashboard/login");
  if (status === 200) redirect(`${socialPath(scope)}?facebook=disconnected#facebook`);
  return { error: problemOf(status, data) };
}

// Connects the page chosen from the list. The key comes from the httpOnly cookie, never the form.
export async function chooseFacebookPage(previousState, formData) {
  const store = await cookies();
  const key = store.get(CHOICE_COOKIE)?.value;
  const pageId = String(formData.get("page_id") ?? "");
  if (!isChoiceKey(key)) return { error: FACEBOOK_PROBLEMS.expired };
  if (!isPageId(pageId)) return { error: "Please choose one of the pages listed." };
  const { status, data } = await staffRequest("/staff-facebook/choose/", { method: "POST", body: { key, page_id: pageId } });
  if (status === 401) redirect("/dashboard/login");
  if (status === 200 && isPostScope(data?.scope)) {
    store.delete({ name: CHOICE_COOKIE, path: CHOICE_PATH });
    redirect(`${socialPath(data.scope)}?facebook=connected#facebook`);
  }
  // The key is used up whatever Facebook said, except when it was never ours to use.
  if (data?.code !== "not_yours") store.delete({ name: CHOICE_COOKIE, path: CHOICE_PATH });
  return { error: problemOf(status, data), scope: isPostScope(data?.scope) ? data.scope : null };
}
