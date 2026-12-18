"use server";

import { redirect } from "next/navigation";
import { isBranchSlug } from "@/Utilities/branchContent.mjs";
import { YOUTUBE_PROBLEMS, connectOutcome, detailsPath } from "@/Utilities/youtubeConnect.mjs";
import { staffRequest } from "./session";

// Connecting a branch's YouTube channel (docs/design/STAFF-APP.md, T30). The API checks who may.

export async function connectYouTube(branch) {
  if (!isBranchSlug(branch)) return { error: YOUTUBE_PROBLEMS.refused };
  const { status, data } = await staffRequest(`/staff/${encodeURIComponent(branch)}/youtube/connect/`, { method: "POST" });
  const outcome = connectOutcome(status, data);
  if (outcome.signedOut) redirect("/dashboard/login");
  // Off to Google's sign-in page; Google sends them back to /dashboard/youtube/connected.
  if (outcome.url) redirect(outcome.url);
  return { error: outcome.error };
}

export async function disconnectYouTube(branch) {
  if (!isBranchSlug(branch)) return { error: YOUTUBE_PROBLEMS.refused };
  const { status } = await staffRequest(`/staff/${encodeURIComponent(branch)}/youtube/disconnect/`, { method: "POST" });
  if (status === 401) redirect("/dashboard/login");
  if (status === 200) redirect(`${detailsPath(branch)}?youtube=disconnected#youtube`);
  return { error: status === 403 ? YOUTUBE_PROBLEMS.not_allowed : "The channel couldn't be disconnected. Please try again." };
}
