"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminActorName, isDirectorAuthenticated } from "@/lib/admin/auth";
import { mergeAdminClients } from "@/lib/admin/client-duplicates";

function value(formData: FormData, key: string) {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

function mergeErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("same channel")) return "channel_conflict";
  if (message.includes("already merged")) return "already_merged";
  if (message.includes("not found")) return "not_found";
  if (message.includes("at least one active lead")) return "archive_all";
  if (message.includes("won lead")) return "archive_won";
  if (message.includes("archive lead selection")) return "archive_invalid";
  if (message.includes("could not find the function") || message.includes("pgrst202")) return "migration_missing";
  return "unknown";
}

export async function mergeClientsAction(formData: FormData) {
  if (!(await isDirectorAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }

  const leftClientId = value(formData, "leftClientId");
  const rightClientId = value(formData, "rightClientId");
  const targetClientId = value(formData, "targetClientId");
  const confirmed = value(formData, "confirmMerge") === "yes";
  const archiveLeadIds = formData.getAll("archiveLeadId");

  if (!leftClientId || !rightClientId || !targetClientId || !confirmed) {
    redirect(
      `/admin/clients/duplicates?left=${encodeURIComponent(leftClientId)}&right=${encodeURIComponent(rightClientId)}&error=confirm`,
    );
  }

  if (![leftClientId, rightClientId].includes(targetClientId)) {
    redirect("/admin/clients/duplicates?error=target");
  }

  const sourceClientId = targetClientId === leftClientId ? rightClientId : leftClientId;
  const actor = await getAdminActorName();

  try {
    await mergeAdminClients({ targetClientId, sourceClientId, actor, archiveLeadIds });
    revalidatePath("/admin/leads");
    revalidatePath("/admin/clients/duplicates");
  } catch (error) {
    console.error("Admin client merge failed", error);
    redirect(
      `/admin/clients/duplicates?left=${encodeURIComponent(leftClientId)}&right=${encodeURIComponent(rightClientId)}&error=${mergeErrorCode(error)}`,
    );
  }

  redirect("/admin/clients/duplicates?saved=merged");
}
