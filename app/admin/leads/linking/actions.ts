"use server";

import { intakeRpc } from "@/lib/lead-system/supabase-rest";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminActorName, isAdminAuthenticated } from "@/lib/admin/auth";
import { assignUnresolvedLeelooMessage } from "@/lib/admin/leads";

function readRequired(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${key} is required`);
  }

  return value.trim();
}

function errorCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("already linked")) return "already_linked";
  if (message.includes("does not belong")) return "client_mismatch";
  if (message.includes("does not require")) return "resolved";
  if (message.includes("not found")) return "not_found";
  return "unknown";
}

export async function assignLeelooQueueItemAction(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }

  const publicId = readRequired(formData, "publicId");
  const webhookEventId = readRequired(formData, "webhookEventId");
  const actorName = await getAdminActorName();

  try {
    await assignUnresolvedLeelooMessage({
      publicId,
      webhookEventId,
      actorName,
    });
  } catch (error) {
    console.error("Leeloo queue item assignment failed", error);
    redirect(`/admin/leads/linking?error=${errorCode(error)}`);
  }

  revalidatePath("/admin/leads");
  revalidatePath("/admin/leads/linking");
  revalidatePath(`/admin/leads/${publicId}`);
  redirect(`/admin/leads/linking?saved=linked&lead=${encodeURIComponent(publicId)}`);
}

export async function routeFrameContact(form: FormData) {
  if (!(await isAdminAuthenticated())) redirect("/admin/leads?auth=invalid");
  const event = readRequired(form, "event");
  const target = readRequired(form, "target");
  let code;
  try {
    code = await intakeRpc("tx_route_frame_event", {
      p_event: event, p_target: target, p_actor: await getAdminActorName(),
    });
  } catch {
    redirect("/admin/leads/linking?error=frame");
  }
  revalidatePath("/admin/leads", "layout");
  redirect("/admin/leads/" + encodeURIComponent(code!));
}
