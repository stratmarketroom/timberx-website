"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clearAdminSession, createAdminSession, getAdminActorName, isAdminAuthenticated } from "@/lib/admin/auth";
import {
  checkAdminLoginAccess,
  recordAdminLoginFailure,
  recordAdminLoginSuccess,
} from "@/lib/admin/login-security";
import { setAdminLeadArchived, updateAdminLeadStatus } from "@/lib/admin/leads";

export async function loginAdmin(formData: FormData) {
  const password = formData.get("password");
  const email = formData.get("email");
  const returnTo = formData.get("returnTo");

  if (typeof email !== "string" || typeof password !== "string") {
    redirect("/admin/leads?auth=invalid");
  }

  const safeReturnTo =
    typeof returnTo === "string" && returnTo.startsWith("/admin") && !returnTo.includes("://") ? returnTo : null;
  const requestHeaders = await headers();
  const identity = {
    email,
    ip: requestHeaders.get("x-forwarded-for") ?? requestHeaders.get("x-real-ip") ?? "unknown",
  };
  const access = await checkAdminLoginAccess(identity);

  if (!access.allowed) {
    const separator = safeReturnTo?.includes("?") ? "&" : "?";
    redirect(safeReturnTo ? `${safeReturnTo}${separator}auth=limited` : "/admin/leads?auth=limited");
  }

  const result = await createAdminSession(email, password);

  if (!result.ok) {
    const failure = await recordAdminLoginFailure(identity);
    const separator = safeReturnTo?.includes("?") ? "&" : "?";
    const reason = result.error.includes("налаштований") ? "missing" : failure.allowed ? "invalid" : "limited";
    redirect(safeReturnTo ? `${safeReturnTo}${separator}auth=${reason}` : `/admin/leads?auth=${reason}`);
  }

  await recordAdminLoginSuccess(identity);

  if (safeReturnTo?.startsWith("/admin/dashboard") && result.role !== "director") {
    await clearAdminSession();
    redirect("/admin/dashboard?auth=director");
  }

  if (safeReturnTo) {
    redirect(safeReturnTo);
  }

  redirect("/admin/leads");
}

export async function logoutAdmin() {
  await clearAdminSession();
  redirect("/admin/leads");
}

export async function updateLeadStatusFromList(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }

  const publicId = formData.get("publicId");
  const returnTo = formData.get("returnTo");

  if (typeof publicId !== "string" || !publicId.trim()) {
    throw new Error("Lead public id is required");
  }

  await updateAdminLeadStatus({
    publicId: publicId.trim(),
    status: formData.get("status"),
    actorName: await getAdminActorName(),
  });

  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${publicId.trim()}`);

  if (typeof returnTo === "string" && returnTo.startsWith("/admin/leads") && !returnTo.includes("://")) {
    redirect(returnTo);
  }

  redirect("/admin/leads");
}

export async function setLeadArchivedAction(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }

  const publicId = formData.get("publicId");
  const returnTo = formData.get("returnTo");
  const archived = formData.get("archived") === "true";

  if (typeof publicId !== "string" || !publicId.trim()) {
    throw new Error("Lead public id is required");
  }

  const cleanPublicId = publicId.trim();

  let result: Awaited<ReturnType<typeof setAdminLeadArchived>>;

  try {
    result = await setAdminLeadArchived({
      publicId: cleanPublicId,
      archived,
      reason: formData.get("reason"),
      note: formData.get("note"),
      actorName: await getAdminActorName(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const archiveError = message.includes("Won lead") ? "won" : "reason";
    redirect(`/admin/leads/${cleanPublicId}?archive=open&archiveError=${archiveError}#archive-lead`);
  }

  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${cleanPublicId}`);

  const saved = archived
    ? result.leelooSync && !result.leelooSync.synced
      ? result.leelooSync.reason === "chat_not_linked"
        ? "archived_no_chat"
        : "archived_sync_failed"
      : "archived"
    : "restored";

  if (typeof returnTo === "string" && returnTo.startsWith("/admin/leads") && !returnTo.includes("://")) {
    const url = new URL(returnTo, "https://timberx.local");
    url.searchParams.set("saved", saved);
    redirect(`${url.pathname}${url.search}`);
  }

  redirect(`/admin/leads/${cleanPublicId}?saved=${saved}`);
}
