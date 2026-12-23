"use server";
import { listCode } from "@/lib/admin/list-code";
import { workEnabled } from "@/lib/admin/lead-work";
import { pilotChatEnabled } from "@/lib/admin/pilot-chat";
import { getAdminActorName, cardIsDefault } from "@/lib/admin/auth";
import { listMutation } from "@/lib/admin/list-rpc";
import { revalidatePath } from "next/cache";
import { saveWork } from "./[publicId]/work-action";
export async function saveListWork(code: string, data: FormData) {
  if (
    !cardIsDefault() ||
    !(await pilotChatEnabled()) ||
    process.env.TIMBERX_CRM_SIMPLE_LIST !== "1"
  )
    return "Доступ закритий.";
  const error = await saveWork(code, data);
  if (!error) {
    revalidatePath("/admin/leads");
    revalidatePath("/admin/leads/" + code);
  }
  return error;
}
export async function completeTask(
  code: string,
  client: string,
  task: string,
  version: string,
  op: "finish" | "undo",
) {
  if (
    !cardIsDefault() ||
    !(await workEnabled()) ||
    !(await pilotChatEnabled()) ||
    !listCode(code) ||
    !["finish", "undo"].includes(op)
  )
    return { error: "Доступ закритий." };
  try {
    const result = await listMutation(code, await getAdminActorName(), {
      client,
      task,
      version,
      op,
    });
    revalidatePath("/admin/leads");
    revalidatePath("/admin/leads/" + code);
    return { version: result.version };
  } catch {
    return {
      error: "Дію не підтверджено. Оновіть сторінку та перевірте завдання.",
    };
  }
}
