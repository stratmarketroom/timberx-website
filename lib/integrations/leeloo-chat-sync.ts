import "server-only";

import { resolveChatTargets } from "./leeloo-channel-refresh";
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
  return (
    cleanString(message.id, 200) ??
    createHash("sha256").update(JSON.stringify(message)).digest("hex")
  );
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
  // Pages may overlap when new messages arrive during pagination.
  const unique = new Map<string, LeelooChatMessage>();
  for (const message of allMessages) {
    const id = getExternalMessageId(message);
    if (!unique.has(id)) unique.set(id, message);
  }
  const rows = Array.from(unique, ([externalId, message]) => {
    const messageType = cleanString(message.type, 100) ?? "UNKNOWN";

    return {
      client_id: clientId,
      // Omit lead_id on upsert so a manual project assignment survives refresh.
      account_id: accountId,
      person_id: personId,
      external_message_id: externalId,
      direction: getDirection(messageType),
      message_type: messageType,
      text: getMessageText(message),
      is_read: typeof message.read === "boolean" ? message.read : null,
      message_created_at:
        cleanDate(message.createdAt) ??
        cleanDate(message.updatedAt) ??
        syncedAt,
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
    filters: {
      account_id: accountId,
      client_id: clientId,
      person_id: personId,
    },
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
  const clientId =
    typeof leads[0]?.client_id === "string" ? leads[0].client_id : null;

  if (!clientId) {
    throw new Error("Lead not found");
  }

  if (process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1") {
    const { targets, incomplete, linked } = await resolveChatTargets(clientId);
    let next = 0,
      synced = 0,
      totalCount = 0,
      failed = 0,
      completed = 0,
      importedAttachments = 0;
    let syncedAt: string | null = null;
    let truncated = false,
      attachmentError = false;
    // Keep requests bounded. A failure on one channel must not cancel the others.
    async function worker() {
      while (next < targets.length) {
        const target = targets[next++];
        try {
          const result = await syncLeelooChatHistory({
            clientId: clientId!,
            ...target,
          });
          synced += result.synced;
          totalCount += result.totalCount;
          truncated ||= result.truncated;
          completed++;
          syncedAt = result.syncedAt;
        } catch {
          failed++;
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(3, targets.length) }, worker),
    );
    if (completed) {
      try {
        importedAttachments = (await syncLeelooClientAttachments(clientId))
          .imported;
      } catch {
        attachmentError = true;
      }
    }
    return {
      synced,
      totalCount,
      truncated,
      syncedAt,
      importedAttachments,
      failed,
      completed,
      warning: !linked
        ? undefined
        : !completed
          ? "chat_unavailable"
          : failed || incomplete || truncated || attachmentError
            ? "chat_partial"
            : undefined,
    };
  }

  const channels = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "account_id,person_id",
    filters: { client_id: clientId },
    order: "is_primary.desc,updated_at.desc",
    limit: 1,
  });
  const accountId =
    typeof channels[0]?.account_id === "string" ? channels[0].account_id : null;
  const personId =
    typeof channels[0]?.person_id === "string" ? channels[0].person_id : null;

  if (!accountId || !personId) {
    return { synced: 0, totalCount: 0, truncated: false, syncedAt: null };
  }

  const chatResult = await syncLeelooChatHistory({
    clientId,
    accountId,
    personId,
  });
  const attachmentResult = await syncLeelooClientAttachments(clientId);

  return { ...chatResult, importedAttachments: attachmentResult.imported };
}
