"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isRowId } from "@/Utilities/branchContent.mjs";
import {
  HYMN_COLLECTIONS,
  formatImportOutcome,
  parseHymnBatch,
  parseVerses,
} from "@/Utilities/hymnText.mjs";
import { currentStaff, staffRequest } from "../../session";

const VALID_COLLECTIONS = new Set(HYMN_COLLECTIONS.map((c) => c.value));

async function requireSuperuser() {
  const { status, data } = await currentStaff();
  if (status === 401) redirect("/dashboard/login");
  return status === 200 && Boolean(data?.is_superuser);
}

function hymnPayload(formData) {
  const verses = parseVerses(formData.get("verses"));
  return {
    collection: String(formData.get("collection") ?? ""),
    number: Number(formData.get("number") ?? 0),
    title: String(formData.get("title") ?? "").trim(),
    verses,
    chorus: String(formData.get("chorus") ?? "").trim(),
    notes: String(formData.get("notes") ?? "").trim(),
  };
}

export async function saveHymn(id, previousState, formData) {
  if (!(await requireSuperuser())) return { error: "Only superusers can change hymns." };
  const isNew = id === null;
  if (!isNew && !isRowId(id)) return { error: "This hymn couldn't be found." };
  const body = hymnPayload(formData);
  const { status, data } = isNew
    ? await staffRequest("/staff-hymns/", { method: "POST", body })
    : await staffRequest(`/staff-hymns/${id}/`, { method: "PATCH", body });
  if (status === 401) redirect("/dashboard/login");
  if (status !== 200 && status !== 201) {
    return {
      error: data?.error || Object.values(data ?? {}).flat().join(" ") || `The API answered ${status}.`,
    };
  }
  revalidatePath("/dashboard/hymns");
  redirect(`/dashboard/hymns?saved=${isNew ? "added" : "changed"}`);
}

export async function deleteHymn(id) {
  if (!(await requireSuperuser())) return { error: "Only superusers can change hymns." };
  if (!isRowId(id)) return { error: "This hymn couldn't be found." };
  const { status } = await staffRequest(`/staff-hymns/${id}/`, { method: "DELETE" });
  if (status === 401) redirect("/dashboard/login");
  if (status !== 204 && status !== 404) return { error: `The API answered ${status}.` };
  revalidatePath("/dashboard/hymns");
  redirect("/dashboard/hymns?saved=deleted");
}

export async function importHymnsText(collection, text) {
  if (!(await requireSuperuser())) return { error: "Only superusers can change hymns." };
  if (!VALID_COLLECTIONS.has(collection)) return { error: "Please choose a collection." };
  const { hymns, errors } = parseHymnBatch(text, collection);
  if (errors.length > 0) {
    return { error: errors[0].message, errors };
  }
  const { status, data } = await staffRequest("/staff-hymns/import/", {
    method: "POST",
    body: { hymns },
  });
  if (status === 401) return { signedOut: true };
  if (status !== 200) {
    return { error: data?.error || `The API answered ${status}.` };
  }
  revalidatePath("/dashboard/hymns");
  return { ok: formatImportOutcome(data), created: data.created, updated: data.updated };
}
