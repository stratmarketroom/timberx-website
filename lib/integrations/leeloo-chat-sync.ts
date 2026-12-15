import "server-only";

import { createHash } from "node:crypto";
import {
  selectSupabaseRows,
  updateSupabaseRows,
  upsertSupabaseRows,
} from "@/lib/lead-system/supabase-rest";
import { getLeelooChatMessages, type LeelooChatMessage } from "./leeloo";
import { syncLeelooClientAttachments } from "./leeloo-attachments";

const pageSize = 100;
const maxPagesPerSync = 20;

function cleanString(value: unknown, maxLength = 10000) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function cleanDate(value: unknown) {
  const text = cleanString(value, 100);

  if (!text) {
    return null;
  }

  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getExternalMessageId(message: LeelooChatMessage) {
  return cleanString(message.id, 200) ?? createHash("sha256")
    .update(JSON.stringify(message))
    .digest("hex");
}

function getDirection(messageType: string) {
  const normalized = messageType.toUpperCase();

  return normalized.includes("YOUR") ||
    normalized.includes("OUTGOING") ||
    normalized.includes("BOT") ||
    normalized.includes("TUNNEL") ||
    normalized.includes("SYSTEM")
    ? "outgoing"
    : "incoming";
}

function getMessageText(message: LeelooChatMessage) {
  if (typeof message.text === "string") {
    return message.text.slice(0, 20000);
  }

  if (message.text === null || message.text === undefined) {
    return null;
  }

  return JSON.stringify(message.text).slice(0, 20000);
}

export async function syncLeelooChatHistory({
  clientId,
  accountId,
  personId,
}: {
  clientId: string;
  accountId: string;
  personId: string;
}) {
  const allMessages: LeelooChatMessage[] = [];
  let totalCount = 0;

  for (let page = 0; page < maxPagesPerSync; page += 1) {
    const offset = page * pageSize;
    const result = await getLeelooChatMessages({
      communicationChannelId: accountId,
      limit: pageSize,
      offset,
    });
    totalCount = result.totalCount;
    allMessages.push(...result.messages);

    if (result.messages.length < pageSize || allMessages.length >= totalCount) {
      break;
    }
  }

  const syncedAt = new Date().toISOString();
  const rows = allMessages.map((message) => {
    const messageType = cleanString(message.type, 100) ?? "UNKNOWN";

    return {
      client_id: clientId,
      lead_id: null,
      account_id: accountId,
      person_id: personId,
      external_message_id: getExternalMessageId(message),
      direction: getDirection(messageType),
      message_type: messageType,
      text: getMessageText(message),
      is_read: typeof message.read === "boolean" ? message.read : null,
      message_created_at:
        cleanDate(message.createdAt) ?? cleanDate(message.updatedAt) ?? syncedAt,
      message_updated_at: cleanDate(message.updatedAt),
      raw_payload: message,
      synced_at: syncedAt,
    };
  });

  for (let index = 0; index < rows.length; index += pageSize) {
    await upsertSupabaseRows({
      table: "leeloo_chat_messages",
      payload: rows.slice(index, index + pageSize),
      onConflict: "account_id,external_message_id",
    });
  }

  await updateSupabaseRows({
    table: "leeloo_communication_channels",
    filters: { account_id: accountId },
    payload: { last_synced_at: syncedAt },
  });

  return {
    synced: rows.length,
    totalCount,
    truncated: totalCount > rows.length,
    syncedAt,
  };
}

export async function syncAdminLeadChatHistory(publicId: string) {
  const leads = await selectSupabaseRows({
    table: "leads",
    select: "id,client_id",
    filters: { public_id: publicId },
    limit: 1,
  });
  const clientId = typeof leads[0]?.client_id === "string" ? leads[0].client_id : null;

  if (!clientId) {
    throw new Error("Lead not found");
  }

  const channels = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "account_id,person_id",
    filters: { client_id: clientId },
    order: "is_primary.desc,updated_at.desc",
    limit: 1,
  });
  const accountId = typeof channels[0]?.account_id === "string" ? channels[0].account_id : null;
  const personId = typeof channels[0]?.person_id === "string" ? channels[0].person_id : null;

  if (!accountId || !personId) {
    return { synced: 0, totalCount: 0, truncated: false, syncedAt: null };
  }

  const chatResult = await syncLeelooChatHistory({ clientId, accountId, personId });
  const attachmentResult = await syncLeelooClientAttachments(clientId);

  return { ...chatResult, importedAttachments: attachmentResult.imported };
}
