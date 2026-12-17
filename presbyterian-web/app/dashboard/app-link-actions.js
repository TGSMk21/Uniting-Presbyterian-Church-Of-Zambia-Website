"use server";

// Signing in to the UPCZ app, and the phones signed in (docs/design/STAFF-APP.md).
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { APP_LINK_COOKIE, appReturnUrl, readAppLink } from "@/Utilities/appLink.mjs";
import { trouble } from "@/Utilities/problems.mjs";
import { staffRequest } from "./session";

export async function linkApp(previousState, formData) {
  const link = readAppLink({ challenge: formData.get("challenge"), state: formData.get("state") });
  if (!link) return { error: "This sign-in link isn't complete. Please start again from the UPCZ app.", url: null };

  const { status, data } = await staffRequest("/auth/app-pass/", { method: "POST", body: { challenge: link.challenge } });
  if (status === 201 && data?.pass) {
    (await cookies()).delete({ name: APP_LINK_COOKIE, path: "/dashboard" });
    return { error: null, url: appReturnUrl({ pass: data.pass, state: link.state }) };
  }
  if (status === 401 || status === 403) redirect("/dashboard/login");
  if (status === 429) return { error: "Too many app sign-ins in the last hour. Please try again later.", url: null };
  return { error: trouble("The app couldn't be signed in right now. Please try again in a moment.", status, data), url: null };
}

export async function endPhone(id) {
  const { status, data } = await staffRequest(`/auth/app-sessions/${Number(id)}/`, { method: "DELETE" });
  if (status === 401) redirect("/dashboard/login");
  if (status !== 204 && status !== 404) {
    return { error: trouble("That phone couldn't be signed out right now. Please try again.", status, data) };
  }
  revalidatePath("/dashboard/phones");
  return { error: null };
}
