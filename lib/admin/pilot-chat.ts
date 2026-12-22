import "server-only";
import { canViewCardPilot, getAdminActorName } from "./auth";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { syncAdminLeadChatHistory } from "@/lib/integrations/leeloo-chat-sync";
import type { ChatCommand } from "./chat-model";

export async function pilotChatEnabled() {
  return (
    process.env.TIMBERX_CRM_PILOT_CHAT === "1" && (await canViewCardPilot())
  );
}
export const canMarkChat = () =>
  process.env.TIMBERX_CRM_PILOT_CHAT_ACTIONS === "1";
export const canSyncChat = () =>
  process.env.TIMBERX_CRM_PILOT_CHAT_SYNC === "1" &&
  process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1";
export async function markPilotChat(code: string, command: ChatCommand) {
  if (
    !(await pilotChatEnabled()) ||
    !canMarkChat() ||
    !/^TX-\d+$/.test(code) ||
    !["assign", "read"].includes(command.op) ||
    typeof command.account !== "string" ||
    !command.account.trim()
  )
    return "Доступ закритий.";
  const ids = command.op === "assign" ? [command.id] : command.ids;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 500 ||
    ids.some((x) => typeof x !== "string" || !x.trim() || x.length > 200)
  )
    return "Перевірте повідомлення.";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return "Доступ закритий.";
  const response = await fetch(
    process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/crm_chat_action",
    {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        apikey: key,
        authorization: "Bearer " + key,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_code: code,
        p_actor: await getAdminActorName(),
        p_op: command.op,
        p_account: command.account,
        p_ids: ids,
      }),
    },
  );
  return response.ok
    ? ""
    : "Не вдалося підтвердити зміну. Оновіть картку й перевірте прив’язку.";
}
export async function refreshPilotChat(code: string) {
  if (!(await pilotChatEnabled()) || !canSyncChat() || !/^TX-\d+$/.test(code))
    throw Error("access");
  const [lead] = await selectSupabaseRows({
    table: "leads",
    select: "id,archived_at",
    filters: { public_id: code },
    limit: 1,
  });
  if (!lead || lead.archived_at) throw Error("archive");
  const result = await syncAdminLeadChatHistory(code);
  if (!("completed" in result) || !result.completed)
    return "Історію не оновлено. Перевірте підключення каналів.";
  return "warning" in result && result.warning
    ? "Історію оновлено частково. Перевірте канали й вкладення."
    : "Оновлено каналів · " + result.completed;
}
