"use server";
import { createHmac } from "node:crypto";
import { cardIsDefault, getAdminActorName } from "@/lib/admin/auth";
import {
  pilotChatEnabled,
  canMarkChat,
  canSyncChat,
} from "@/lib/admin/pilot-chat";
import { isChatChannel } from "@/lib/admin/chat-model";
import {
  parseLeelooChatUrl,
  getLeelooPersonByAccountId,
  isLeelooEmailChannel,
} from "@/lib/integrations/leeloo";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";

const conflict =
  "Цей чат або профіль Leeloo вже пов’язаний з іншим клієнтом. Перевірте посилання.";
const invalid = "Вставте повне посилання на чат із адресного рядка Leeloo.";
const stale = "Дані змінилися або минуло 5 хвилин. Перевірте чат ще раз.";
const existing = "Цей чат уже прив’язано до клієнта.";
const failed =
  "Не вдалося підтвердити прив’язку. Оновіть картку й перевірте канали.";
type Result =
  | { error: string }
  | { done: string }
  | {
      preview: {
        name: string;
        channel: string;
        contact: string;
        token: string;
      };
    };

export async function inspectOrLinkChat(
  code: string,
  client: string,
  url: string,
  token?: string,
): Promise<Result> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !key ||
    !cardIsDefault() ||
    !canMarkChat() ||
    !canSyncChat() ||
    !(await pilotChatEnabled()) ||
    typeof code !== "string" ||
    !/^TX-\d+$/.test(code)
  )
    return { error: "Доступ закритий." };
  let account, person;
  try {
    if (typeof url !== "string" || url.length > 500) return { error: invalid };
    const target = parseLeelooChatUrl(url);
    account = target.accountId;
    person = target.personId;
    if (
      ![account, person].every(
        (v) => /^[\w:@+.-]{1,200}$/.test(v) && v !== "." && v !== "..",
      )
    )
      return { error: invalid };
  } catch {
    return { error: invalid };
  }
  let saving = false;
  try {
    const [lead] = await selectSupabaseRows({
      table: "leads",
      select: "client_id,archived_at",
      filters: { public_id: code },
    });
    if (!lead || lead.archived_at || !client || client !== lead.client_id)
      return { error: "Заявка змінилася. Оновіть картку." };
    const owners = (filters: Record<string, string>) =>
      selectSupabaseRows({
        table: "leeloo_communication_channels",
        select: "person_id,client_id",
        filters,
      });
    const [accounts, people] = await Promise.all([
      owners({ account_id: account }),
      owners({ person_id: person }),
    ]);
    if (
      [...accounts, ...people].some(
        (x) => x.client_id !== client || x.person_id !== person,
      )
    )
      return { error: conflict };
    if (accounts.length) return { done: existing };
    const profile = await getLeelooPersonByAccountId(account);
    const entry = profile.accounts?.find((a) => a.account_id === account);
    const channel = entry?.from?.trim() || "";
    if (
      profile.id !== person ||
      !entry ||
      !isChatChannel(channel) ||
      isLeelooEmailChannel(channel) ||
      /^(disconnected|inactive|unsubscribed|blocked|deleted|disabled|unavailable|unlinked)$/i.test(
        entry.connection_status?.trim() || "",
      )
    )
      return {
        error:
          "Не вдалося підтвердити активний чат цього профілю. Перевірте посилання та канал у Leeloo.",
      };
    const name = profile.name?.trim() || "";
    const digits = String(profile.phone || "").replace(/\D/g, "");
    const contact = [
      digits.length >= 4 ? "••• " + digits.slice(-4) : "",
      profile.email?.replace(/^(.).*@/, "$1•••@"),
    ]
      .filter(Boolean)
      .join(" · ");
    if (!name && !contact)
      return { error: "У профілі немає імені або контакту для перевірки." };
    const chat = {
      account,
      person,
      connection: entry.connection_id || account,
      channel: channel.toLowerCase(),
      name: name || null,
    };
    const actor = await getAdminActorName();
    const expires =
      token === undefined ? Date.now() + 300000 : Number(token.split(".")[0]);
    const signature = createHmac("sha256", key)
      .update(
        JSON.stringify([
          "link-chat-v1",
          code,
          client,
          actor,
          chat,
          profile.phone,
          profile.email,
          expires,
        ]),
      )
      .digest("hex");
    const proof = expires + "." + signature;
    if (token === undefined)
      return {
        preview: { name: name || "Без імені", channel, contact, token: proof },
      };
    if (token !== proof || expires < Date.now()) return { error: stale };
    saving = true;
    const response = await fetch(
      process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/crm_link_chat",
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
          p_client: client,
          p_actor: actor,
          p_chat: chat,
        }),
      },
    );
    if (!response.ok) return { error: failed };
    const status = await response.json();
    if (status === "conflict") return { error: conflict };
    if (status === "existing") return { done: existing };
    if (status !== "linked") return { error: failed };
    return {
      done: "Чат прив’язано. Щоб завантажити листування, у вкладці «Чат» натисніть «Оновити з Leeloo».",
    };
  } catch {
    return {
      error: saving
        ? failed
        : "Не вдалося перевірити чат. Перевірте посилання або спробуйте пізніше.",
    };
  }
}
