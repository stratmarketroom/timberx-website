"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminActorName, isAdminAuthenticated } from "@/lib/admin/auth";
import { syncAdminLeadChatHistory } from "@/lib/integrations/leeloo-chat-sync";
import {
  addAdminClientContact,
  editAdminContact,
  addAdminLeadNote,
  assignUnresolvedLeelooMessage,
  completeAdminLeadFileUpload,
  createAdminFileShare,
  createDocumentBundle,
  deleteAdminLeadFile,
  linkAdminLeadToLeelooChat,
  prepareAdminLeadFileUploads,
  revokeAdminFileShare,
  revokeDocumentBundle,
  sendAdminFileShareViaLeeloo,
  sendBusinessLetter,
  syncAdminLeadToLeeloo,
  updateAdminClientFields,
  updateAdminLeadWorkingFields,
  uploadAdminLeadFile,
} from "@/lib/admin/leads";

type PrepareFileUploadInput = {
  publicId: string;
  files: { name: string; size: number; type: string; category?: string }[];
  fileCategory: string;
};

export async function sendBusinessLetterAction(form: FormData) {
  await requireAdmin();
  const publicId = readPublicId(form);
  const result = await sendBusinessLetter(publicId, form, await getAdminActorName());
  if (form.has("fileId") || result.results.some(r => r.ok)) revalidatePath(`/admin/leads/${publicId}`);
  return result;
}

export async function createBundleAction(form: FormData) {
  await requireAdmin();
  const publicId = readPublicId(form);
  const result = await createDocumentBundle(publicId, form, await getAdminActorName());
  if (result.url) revalidatePath(`/admin/leads/${publicId}`);
  return result;
}

export async function revokeBundleAction(form: FormData) {
  await requireAdmin();
  const publicId = readPublicId(form);
  await revokeDocumentBundle(publicId, String(form.get("bundleId") ?? ""));
  revalidatePath(`/admin/leads/${publicId}`);
}

function readPublicId(formData: FormData) {
  const publicId = formData.get("publicId");

  if (typeof publicId !== "string" || !publicId.trim()) {
    throw new Error("Lead public id is required");
  }

  return publicId.trim();
}

async function requireAdmin() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }
}

function redirectBack(publicId: string, saved: string) {
  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${publicId}`);
  const hash = ["file", "share", "file_sent"].includes(saved) ? "#proposal-send" : "";
  redirect(`/admin/leads/${publicId}?saved=${saved}${hash}`);
}

function redirectWithUploadError(publicId: string, errorCode: string) {
  revalidatePath(`/admin/leads/${publicId}`);
  redirect(`/admin/leads/${publicId}?uploadError=${errorCode}#proposal-send`);
}

function redirectWithIntegrationError(publicId: string, errorCode: string) {
  revalidatePath(`/admin/leads/${publicId}`);
  redirect(`/admin/leads/${publicId}?integrationError=${errorCode}`);
}

function redirectWithShareError(publicId: string, errorCode: string) {
  revalidatePath(`/admin/leads/${publicId}`);
  redirect(`/admin/leads/${publicId}?shareError=${errorCode}#proposal-send`);
}

function redirectWithSendError(publicId: string, errorCode: string) {
  revalidatePath(`/admin/leads/${publicId}`);
  redirect(`/admin/leads/${publicId}?sendError=${errorCode}#proposal-send`);
}

function getSendErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("document recipient")) return "recipient";
  if (message.includes("notification skipped")) return "skipped";
  if (message.includes("invalid plain message")) return "plain";
  if (message.includes("batch incomplete")) return "batch";
  if (message.includes("not linked")) return "chat_missing";
  if (message.includes("not active")) return "share_inactive";
  if (message.includes("secure link")) return "link_missing";
  if (message.includes("required")) return "message_required";
  if (message.includes("leeloo")) return "leeloo_failed";
  return "unknown";
}

function getShareErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("category")) return "category";
  if (message.includes("duration")) return "duration";
  if (message.includes("not found")) return "not_found";
  if (message.includes("insert") || message.includes("database")) return "database";
  return "unknown";
}

function getIntegrationErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("already linked")) {
    return "already_linked";
  }

  if (message.includes("account owner")) {
    return "owner_mismatch";
  }

  if (message.includes("url") || message.includes("required")) {
    return "invalid_url";
  }

  if (message.includes("leeloo") || message.includes("fetch failed")) {
    return "leeloo_unavailable";
  }

  return "unknown";
}

function getUploadErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("too large")) {
    return "too_large";
  }

  if (message.includes("format")) {
    return "format";
  }

  if (message.includes("required")) {
    return "required";
  }

  if (message.includes("storage") || message.includes("bucket")) {
    return "storage";
  }

  if (message.includes("insert") || message.includes("database") || message.includes("supabase admin")) {
    return "database";
  }

  if (message.includes("fetch failed") || message.includes("network")) {
    return "network";
  }

  if (message.includes("lead not found")) {
    return "lead_not_found";
  }

  return "unknown";
}

export async function updateLeadAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  await updateAdminLeadWorkingFields({
    publicId,
    productInterest: formData.get("productInterest"),
    productInterestOther: formData.get("productInterestOther"),
    projectTitle: formData.get("projectTitle"),
    projectType: formData.get("projectType"),
    projectTypeOther: formData.get("projectTypeOther"),
    scale: formData.get("scale"),
    location: formData.get("location"),
    timeline: formData.get("timeline"),
    status: formData.get("status"),
    priority: formData.get("priority"),
    proposalAmount: formData.get("proposalAmount"),
    proposalCurrency: formData.get("proposalCurrency"),
    specialTermsValue: formData.get("specialTermsValue"),
    specialTermsUnit: formData.get("specialTermsUnit"),
    wonAmount: formData.get("wonAmount"),
    wonCurrency: formData.get("wonCurrency"),
    note: formData.get("note"),
    actorName,
  });

  redirectBack(publicId, "lead");
}

export async function updateClientAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  await updateAdminClientFields({
    publicId,
    name: formData.get("name"),
    company: formData.get("company"),
    clientType: formData.get("clientType"),
    clientTypeOther: formData.get("clientTypeOther"),
    relationshipStatus: formData.get("relationshipStatus"),
    relationshipStatusOther: formData.get("relationshipStatusOther"),
    note: formData.get("note"),
    actorName,
  });

  redirectBack(publicId, "client");
}

export async function addNoteAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  await addAdminLeadNote({
    publicId,
    text: formData.get("text"),
    actorName,
  });

  redirectBack(publicId, "note");
}

export async function assignUnresolvedLeelooMessageAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  await assignUnresolvedLeelooMessage({
    publicId,
    webhookEventId: formData.get("webhookEventId"),
    actorName,
  });

  redirectBack(publicId, "telegram-linked");
}

export async function editContactAction(form:FormData) {
  await requireAdmin();
  const publicId = readPublicId(form);
  await editAdminContact(publicId, form, await getAdminActorName());
  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${publicId}`);
}

export async function addContactAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  const result = await addAdminClientContact({
    publicId,
    contactType: formData.get("contactType"),
    contactValue: formData.get("contactValue"),
    label: formData.get("label"),
    isPrimary: formData.get("isPrimary"),
    actorName,
  });

  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${publicId}`);
  redirect(`/admin/leads/${publicId}?saved=${result || "contact"}#contacts`);
}

export async function uploadFileAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    throw new Error("File is required");
  }

  try {
    await uploadAdminLeadFile({
      publicId,
      file,
      fileCategory: formData.get("fileCategory"),
      actorName,
    });
  } catch (error) {
    console.error("Admin lead file upload failed", error);
    redirectWithUploadError(publicId, getUploadErrorCode(error));
  }

  redirectBack(publicId, "file");
}

export async function prepareFileUploadAction(input: PrepareFileUploadInput) {
  await requireAdmin();

  return prepareAdminLeadFileUploads(input);
}

export async function completeFileUploadAction(receipt: string, last: boolean) {
  await requireAdmin();
  const actorName = await getAdminActorName();
  const result = await completeAdminLeadFileUpload({ receipt, actorName });

  // Refresh only after the batch so the first file cannot unmount the upload form.
  if (last) {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/leads/[publicId]", "page");
  }

  return result;
}

export async function deleteFileAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  if(formData.get("confirmation")!=="delete") return {deleted:false};
  const result = await deleteAdminLeadFile({
    publicId,
    fileId: formData.get("fileId"),
    actorName,
  });

  revalidatePath(`/admin/leads/${publicId}`);
  return result;
}

export async function linkLeelooChatAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  try {
    await linkAdminLeadToLeelooChat({
      publicId,
      chatUrl: formData.get("chatUrl"),
      actorName,
    });
  } catch (error) {
    console.error("Admin Leeloo chat link failed", error);
    redirectWithIntegrationError(publicId, getIntegrationErrorCode(error));
  }

  redirectBack(publicId, "leeloo");
}

export async function syncLeelooChatAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);

  // The destination page already refreshes all channels. Do not fetch twice.
  if (process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1") {
    redirect(`/admin/leads/${encodeURIComponent(publicId)}/?refresh=chat`);
  }

  try {
    await syncAdminLeadChatHistory(publicId);
  } catch (error) {
    console.error("Admin Leeloo chat history sync failed", error);
    redirectWithIntegrationError(publicId, "leeloo_unavailable");
  }

  redirectBack(publicId, "leeloo_synced");
}

export async function syncLeelooDealAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);

  try {
    await syncAdminLeadToLeeloo(publicId);
  } catch (error) {
    console.error("Admin Leeloo deal sync failed", error);
    redirectWithIntegrationError(publicId, "deal_sync_failed");
  }

  redirectBack(publicId, "leeloo_deal_synced");
}

export async function createFileShareAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  try {
    await createAdminFileShare({
      publicId,
      fileId: formData.get("fileId"),
      expiresInDays: formData.get("expiresInDays"),
      actorName,
    });
  } catch (error) {
    console.error("Admin file share creation failed", error);
    redirectWithShareError(publicId, getShareErrorCode(error));
  }

  redirectBack(publicId, "share");
}

export async function revokeFileShareAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  try {
    await revokeAdminFileShare({
      publicId,
      shareId: formData.get("shareId"),
      actorName,
    });
  } catch (error) {
    console.error("Admin file share revocation failed", error);
    redirectWithShareError(publicId, getShareErrorCode(error));
  }

  redirectBack(publicId, "share_revoked");
}

export async function sendFileShareAction(formData: FormData) {
  await requireAdmin();

  const publicId = readPublicId(formData);
  const actorName = await getAdminActorName();

  try {
    await sendAdminFileShareViaLeeloo(publicId, formData, actorName);
  } catch (error) {
    console.error("Admin Leeloo file delivery failed", error);
    redirectWithSendError(publicId, getSendErrorCode(error));
  }

  redirectBack(publicId, "file_sent");
}
