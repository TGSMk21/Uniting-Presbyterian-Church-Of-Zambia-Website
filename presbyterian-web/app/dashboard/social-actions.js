"use server";

// Posts for Facebook and WhatsApp (docs/design/SOCIAL.md, T32). The API checks who may write,
// approve and plan every post; these only pass the dashboard's forms on.
import { redirect } from "next/navigation";
import { isPostId, isPostScope, postFailure, postFromForm } from "@/Utilities/socialPosts.mjs";
import { staffRequest } from "./session";

const OUT_OF_DATE = "This page is out of date, so nothing was changed. Reload it and try again.";
const UPLOAD_TIMEOUT_MS = 45000;
const ACTIONS = new Set(["submit", "approve", "send-back", "posted"]);

function postsPath(scope, id, action) {
  return `/staff/${encodeURIComponent(scope)}/posts/${id ? `${id}/` : ""}${action ? `${action}/` : ""}`;
}

function failed(status, data) {
  const failure = postFailure(status, data);
  if (failure.signedOut) redirect("/dashboard/login");
  return failure;
}

// Adds a post when `id` is null, otherwise saves changes to it.
export async function savePost(scope, id, previousState, formData) {
  const typed = Object.fromEntries(
    ["title", "facebook_text", "whatsapp_text", "link", "planned_date", "planned_time"].map((key) => [key, String(formData.get(key) ?? "")]),
  );
  if (!isPostScope(scope) || (id !== null && !isPostId(id))) return { error: OUT_OF_DATE, fields: {}, values: typed };
  const { values, errors } = postFromForm(formData);
  if (Object.keys(errors).length) return { error: null, fields: errors, values: typed };

  const isNew = id === null;
  const { status, data } = await staffRequest(postsPath(scope, id), { method: isNew ? "POST" : "PATCH", body: values });
  if (status === 201) redirect(`/dashboard/social/${scope}/${data.id}?saved=added`);
  if (status === 200) redirect(`/dashboard/social/${scope}/${id}?saved=changed`);
  return { ...failed(status, data), values: typed };
}

// Send to the minister, approve, send back with a note, or mark where it went.
export async function postStep(scope, id, action, body = {}) {
  if (!isPostScope(scope) || !isPostId(id) || !ACTIONS.has(action)) return { error: OUT_OF_DATE, fields: {} };
  const { status, data } = await staffRequest(postsPath(scope, id, action), { method: "POST", body });
  if (status === 200) return { ok: true, post: data };
  return failed(status, data);
}

export async function deletePost(scope, id) {
  if (!isPostScope(scope) || !isPostId(id)) return { error: OUT_OF_DATE, fields: {} };
  const { status, data } = await staffRequest(postsPath(scope, id), { method: "DELETE" });
  if (status === 204) redirect(`/dashboard/social/${scope}?saved=deleted`);
  return failed(status, data);
}

// Use another picture, or (with no file) go back to the item's own.
export async function changePostPicture(scope, id, formData) {
  if (!isPostScope(scope) || !isPostId(id)) return { error: OUT_OF_DATE, fields: {} };
  const file = formData?.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "Please choose a picture.", fields: {} };
  const upload = new FormData();
  upload.append("image", file, file.name || "picture");
  const { status, data } = await staffRequest(postsPath(scope, id, "picture"), {
    method: "POST",
    formData: upload,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
  if (status === 200) return { ok: true, post: data };
  const failure = failed(status, data);
  return { error: failure.fields?.image || failure.error, fields: {} };
}

export async function removePostPicture(scope, id) {
  if (!isPostScope(scope) || !isPostId(id)) return { error: OUT_OF_DATE, fields: {} };
  const { status, data } = await staffRequest(postsPath(scope, id, "picture"), { method: "DELETE" });
  if (status === 200) return { ok: true, post: data };
  return failed(status, data);
}
