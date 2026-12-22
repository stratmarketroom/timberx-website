"use server";
import { markPilotChat, refreshPilotChat } from "@/lib/admin/pilot-chat";
import { getAdminRole, getAdminActorName } from "@/lib/admin/auth";
import { chatEnabled, demoOrigin } from "@/lib/admin/message-access";
import type { ChatCommand } from "@/lib/admin/chat-model";
export async function chatAction(code: string, command: ChatCommand) {
  if (process.env.TIMBERX_CRM_CARD_PILOT === "1") {
    try {
      return await markPilotChat(code, command);
    } catch {
      return "Не вдалося підтвердити зміну. Оновіть картку.";
    }
  }
  if (!chatEnabled() || !/^TX-\d+$/.test(code) || !(await getAdminRole()))
    return "Доступ закритий.";
  try {
    const result = await fetch(demoOrigin + "/chat/" + code, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        apikey: "demo-no-api-key",
        "content-type": "application/json",
      },
      body: JSON.stringify({ command, actor: await getAdminActorName() }),
    });
    if (result.ok) return "";
    const payload = await result.json();
    return String(payload.error || "Дію відхилено.");
  } catch {
    return "Немає підтвердження. Перевірте історію перед повторною спробою.";
  }
}

export async function syncCardChat(code: string) {
  try {
    return await refreshPilotChat(code);
  } catch {
    return "Історію не оновлено. Збережені повідомлення доступні.";
  }
}
