import "server-only";

import { createHash } from "node:crypto";
import { createLeadPublicId, findLeadByPublicId } from "@/lib/lead-system/leads";
import {
  intakeRpc,
  insertSupabaseRow,
  selectSupabaseRows,
  updateSupabaseRows,
} from "@/lib/lead-system/supabase-rest";
import { getLeelooPersonByAccountId, isLeelooEmailChannel, type LeelooPerson } from "./leeloo";
import { syncLeelooChatHistory } from "./leeloo-chat-sync";
import { importLeelooAttachment } from "./leeloo-attachments";

type LeelooWebhookData = Record<string, unknown> & {
  account_id?: unknown;
  created_at?: unknown;
  text?: unknown;
};

export type LeelooWebhookEvent = {
  type?: unknown;
  data?: unknown;
};

const supportedEventTypes = new Set(["INCOME_MESSAGE", "SUBSCRIBE"]);

function cleanString(value: unknown, maxLength = 500) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function normalizeEmail(value: string | null) {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  if (!normalized || normalized === "not_defined" || !normalized.includes("@")) {
    return null;
  }

  return normalized;
}

function normalizePhone(value: string | null) {
  if (!value) {
    return null;
  }

  const normalized = value.replace(/[^\d+]/g, "");
  return normalized ? (normalized.startsWith("+") ? normalized : `+${normalized}`) : null;
}

function createClientPublicId() {
  const timestamp = new Date().toISOString().replace(/\D/g, "").slice(2, 17);
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `TXC-${timestamp}${suffix}`;
}

function getEventDedupeKey(type: string, data: LeelooWebhookData) {
  return createHash("sha256")
    .update(JSON.stringify({ type, data }))
    .digest("hex");
}

// A mutable person field may already describe another submission.
function quizReference(fields: unknown) {
  if (!Array.isArray(fields)) return null;
  const values = fields.filter(f => f?.name === "crm_lead_id").map(f => f.value);
  if (values.length > 1) throw new Error("Ambiguous quiz reference");
  return cleanString(values[0]);
}

// Use only the SUBSCRIBE event's own UTM. A profile can still point to a closed lead.
function quizTicket(type: string, data: LeelooWebhookData) {
  if (type !== "SUBSCRIBE" || process.env.TIMBERX_QUIZ_CONFIRM !== "1") return null;
  const marks = data.utm_marks;
  const content = marks && typeof marks === "object" && "utm_content" in marks
    ? marks.utm_content : null;
  // Accept outstanding frame tickets after the site stops issuing new ones.
  if (typeof content === "string" && content.startsWith("txframe_")) {
    const frame = /^txframe_([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.exec(content);
    if (!frame || data.leadgentool_id !== "6b200ea38542103b4aa2f647") {
      throw new Error("Missing or mismatched frame ticket");
    }
    return { id: frame[1], form: "ag6c2b" };
  }
  if (typeof content === "string" && content.startsWith("txglulam_")) {
    const glulam = /^txglulam_([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.exec(content);
    if (!glulam || data.leadgentool_id !== "6b2ce0dab4497a00b80973fc") {
      throw new Error("Missing or mismatched glulam ticket");
    }
    return { id: glulam[1], form: "otxyt4" };
  }
  if (typeof content === "string" && content.startsWith("txmod_")) {
    const modular = /^txmod_([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.exec(content);
    if (!modular || data.leadgentool_id !== "6b2ce1305e2b4d7ecc7701d2") {
      throw new Error("Missing or mismatched modular ticket");
    }
    return { id: modular[1], form: "vy1vvo" };
  }
  if (typeof content === "string" && /^(txsite|txmail)_/.test(content)) {
    const general = /^(txsite|txmail)_([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.exec(content);
    const email = general?.[1] === "txmail";
    if (!general || data.leadgentool_id !== (email ? "6b216c3769841f0feb6bc394" : "6b154a15adaddbe301a688d3")) {
      throw new Error("Missing or mismatched general ticket");
    }
    return { id: general[2], form: email ? "f5zldy" : "jto6ee" };
  }
  const expectedId = process.env.TIMBERX_TRUSS_LGT_ID?.trim();
  const isTruss = expectedId ? data.leadgentool_id === expectedId
    : data.leadgentool_name === "Ферми МЗП_Месенджер";
  const match = typeof content === "string"
    ? /^roof_([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.exec(content)
    : null;
  if (!isTruss && !match) return null;
  if (!isTruss || !match) throw new Error("Missing or mismatched truss ticket");
  return { id: match[1], form: "893ihl" };
}

async function confirmQuiz(ticket: {id: string; form: string}, data: LeelooWebhookData, person: LeelooPerson,
  accountId: string, channel: string) {
  const account = person.accounts?.find(a => a.account_id === accountId);
  if ((data.person_id != null && data.person_id !== person.id) ||
      (data.connection_id != null && data.connection_id !== account?.connection_id) ||
      !account?.from || account.connection_status === "disconnected" || !person.id || process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" ||
      !["telegram", "email"].includes(channel)) throw new Error("Unconfirmed quiz channel");
  const email = normalizeEmail(cleanString(person.email));
  const eventEmail = normalizeEmail(cleanString(data.email));
  if (channel === "email" && (!email || (eventEmail && eventEmail !== email))) {
    throw new Error("Conflicting quiz address");
  }
  const routed = ticket.form !== "893ihl";
  const code = await intakeRpc(routed ? "tx_confirm_routed" : "tx_confirm", {
    ...(routed ? { p_form: ticket.form } : {}),
    p_ticket: ticket.id, p_person: person.id, p_account: accountId,
    p_channel: channel, p_connection: account.connection_id ?? null,
    p_email: channel === "email" ? email : null,
  });
  if (code?.startsWith("DIRECT:")) return code;
  const lead = code && await findLeadByPublicId(code);
  if (!lead) throw new Error("Confirmed quiz missing");
  return lead;
}

function getLeadPublicId(data: LeelooWebhookData, customFields: unknown) {
  if (process.env.TIMBERX_QUIZ_CONFIRM === "1") {
    // Legacy quiz links can still carry their TX reference on the person.
    // Truss subscriptions have already passed the mandatory ticket check.
    const reference = cleanString(data.crm_lead_id) ?? quizReference(data.custom_fields) ??
      quizReference(customFields);
    return reference && /^TX-[0-9]+$/.test(reference) ? reference : null;
  }
  const serialized = JSON.stringify({ data, customFields });
  const matched = serialized.match(/[TТ][XХ]-[A-Z0-9]+/iu)?.[0];

  if (!matched) {
    return null;
  }

  return matched
    .replace(/^Т/iu, "T")
    .replace(/^TХ/iu, "TX")
    .toUpperCase();
}

function getTelegramUsername(data: LeelooWebhookData) {
  const candidates = [data.telegram_username, data.username, data.account_name];

  for (const candidate of candidates) {
    const value = cleanString(candidate, 100)?.replace(/^@/, "");

    if (value && /^[A-Za-z0-9_]{5,32}$/.test(value)) {
      return value;
    }
  }

  return null;
}

async function findMappedClient(accountId: string) {
  const rows = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "client_id",
    filters: { account_id: accountId },
    limit: 1,
  });
  const clientId = rows[0]?.client_id;

  return typeof clientId === "string" ? clientId : null;
}

async function findClientByContact(contactType: "phone" | "email", contactValue: string) {
  const rows = await selectSupabaseRows({
    table: "client_contacts",
    select: "client_id",
    filters: {
      contact_type: contactType,
      contact_value: contactValue,
    },
    limit: 1,
  });
  const clientId = rows[0]?.client_id;

  return typeof clientId === "string" ? clientId : null;
}

async function findClientByTelegramUsername(username: string | null) {
  if (!username) {
    return null;
  }

  const rows = await selectSupabaseRows({
    table: "client_contacts",
    select: "client_id",
    filters: { contact_type: "telegram" },
    rawFilters: { label: `ilike.*@${username}*` },
    limit: 2,
  });

  if (rows.length !== 1) {
    return null;
  }

  return typeof rows[0].client_id === "string" ? rows[0].client_id : null;
}

async function createClient(person: LeelooPerson) {
  const rows = await insertSupabaseRow({
    table: "clients",
    payload: {
      public_id: createClientPublicId(),
      name: cleanString(person.name, 200) ?? "Клієнт з Leeloo",
      client_type: "unknown",
    },
  });
  const clientId = rows[0]?.id;

  if (typeof clientId !== "string") {
    throw new Error("Supabase did not return created Leeloo client id");
  }

  return clientId;
}

async function insertContactIfMissing({
  clientId,
  contactType,
  contactValue,
  label,
  isPrimary,
}: {
  clientId: string;
  contactType: "phone" | "email";
  contactValue: string | null;
  label: string;
  isPrimary: boolean;
}) {
  if (!contactValue) {
    return;
  }

  try {
    const primary = isPrimary && await selectSupabaseRows({
      table:"client_contacts",select:"id",filters:{client_id:clientId,contact_type:contactType,is_primary:true},limit:1,
    });
    await insertSupabaseRow({
      table: "client_contacts",
      payload: {
        client_id: clientId,
        contact_type: contactType,
        contact_value: contactValue,
        label,
        is_primary: primary && primary.length===0,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (!message.includes("duplicate key")) {
      throw error;
    }
  }
}

function incomingChannel(person: LeelooPerson, data: LeelooWebhookData, accountId: string) {
  if (process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1") return "telegram";
  const account = person.accounts?.find(a => a.account_id === accountId);
  const channel = (cleanString(account?.from, 50) || cleanString(data.from, 50) || "")
    .toLowerCase().replace(/[\s_-]/g, "");
  if (isLeelooEmailChannel(channel)) return "email";
  return ["telegram", "viber", "whatsapp"].includes(channel) ? channel : "leeloo";
}

async function resolveClient({
  data,
  person,
}: {
  data: LeelooWebhookData;
  person: LeelooPerson;
}) {
  const phone = normalizePhone(cleanString(person.phone, 100) ?? cleanString(data.phone, 100));
  const email = normalizeEmail(cleanString(person.email, 200) ?? cleanString(data.email, 200));
  const username = incomingChannel(person, data, String(data.account_id)) === "telegram" ? getTelegramUsername(data) : null;
  const clientId =
    (phone ? await findClientByContact("phone", phone) : null) ??
    (email ? await findClientByContact("email", email) : null) ??
    (await findClientByTelegramUsername(username)) ??
    (await createClient(person));

  await insertContactIfMissing({
    clientId,
    contactType: "phone",
    contactValue: phone,
    label: "Телефон з Leeloo",
    isPrimary: true,
  });
  await insertContactIfMissing({
    clientId,
    contactType: "email",
    contactValue: email,
    label: "Email з Leeloo",
    isPrimary: !phone,
  });

  return { clientId, lead: null };
}

async function createFirstMessageLead(clientId: string, channel: string) {
  const created = await insertSupabaseRow({
    table: "leads",
    payload: {
      public_id: await createLeadPublicId(),
      client_id: clientId,
      source_page: "leeloo",
      source_cta: "income_message",
      initial_channel: channel,
      status: "new",
      priority: "warm",
    },
  });
  const createdLead = created[0];

  if (typeof createdLead?.id !== "string") {
    throw new Error("Supabase did not return created Leeloo lead id");
  }

  return { id: createdLead.id };
}

async function resolveConversationLead(clientId: string, type: string, channel: string) {
  // Put all unarchived leads first. Two rows distinguish a unique match from
  // several matches and an archived history from a first-ever conversation.
  const rows = await selectSupabaseRows({
    table: "leads",
    select: "id,archived_at",
    filters: { client_id: clientId },
    order: "archived_at.asc.nullsfirst",
    limit: 2,
  });

  if (rows.length === 0 && type === "INCOME_MESSAGE") {
    return createFirstMessageLead(clientId, channel);
  }
  const active = rows.filter(row => row.archived_at == null);
  return active.length === 1 && typeof active[0].id === "string" ? { id: active[0].id } : null;
}

async function saveLeelooMapping({
  accountId,
  clientId,
  data,
  person,
}: {
  accountId: string;
  clientId: string;
  data: LeelooWebhookData;
  person: LeelooPerson;
}) {
  const multi = process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1";
  const account = person.accounts?.find((item) => item.account_id === accountId) ??
    (multi ? undefined : person.accounts?.[0]);
  const payload = {
    client_id: clientId,
    person_id: cleanString(person.id, 100) ?? accountId,
    communication_channel_id: cleanString(account?.connection_id, 100) ?? accountId,
    channel_type: cleanString(account?.from, 50)?.toLowerCase() ?? cleanString(data.from, 50)?.toLowerCase(),
    display_name: cleanString(person.name, 200) ?? cleanString(data.account_name, 200),
    ...(multi ? {} : { is_primary: true, last_synced_at: new Date().toISOString() }),
  };
  const existingRows = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "id,client_id,person_id",
    filters: { account_id: accountId },
    limit: 1,
  });
  const existingId = existingRows[0]?.id;

  if (typeof existingId === "string") {
    if (multi && (existingRows[0].client_id !== clientId ||
        (person.id && existingRows[0].person_id !== person.id))) {
      throw new Error("Channel owner mismatch");
    }
    await updateSupabaseRows({
      table: "leeloo_communication_channels",
      filters: multi
        ? { id: existingId, client_id: clientId, person_id: payload.person_id, account_id: accountId }
        : { id: existingId },
      payload,
    });
    return;
  }

  const prior = multi ? await selectSupabaseRows({
    table: "leeloo_communication_channels", select: "id", filters: { client_id: clientId }, limit: 1,
  }) : [];
  await insertSupabaseRow({
    table: "leeloo_communication_channels",
    payload: {
      account_id: accountId,
      is_primary: prior.length === 0,
      ...payload,
    },
  });
}

async function createWebhookReceipt(type: string, data: LeelooWebhookData) {
  const dedupeKey = getEventDedupeKey(type, data);

  try {
    const rows = await insertSupabaseRow({
      table: "integration_webhook_events",
      payload: {
        provider: "leeloo",
        event_type: type,
        dedupe_key: dedupeKey,
        payload: { type, data },
        status: "processing",
      },
    });
    const receiptId = rows[0]?.id;

    if (typeof receiptId !== "string") {
      throw new Error("Supabase did not return Leeloo webhook receipt id");
    }

    return { receiptId, dedupeKey, duplicate: false as const };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (message.includes("duplicate key")) {
      const rows = await selectSupabaseRows({
        table: "integration_webhook_events",
        select: "id,status",
        filters: { dedupe_key: dedupeKey },
        limit: 1,
      });
      const existingId = rows[0]?.id;
      const existingStatus = rows[0]?.status;

      if (typeof existingId === "string" && existingStatus === "failed") {
        await updateSupabaseRows({
          table: "integration_webhook_events",
          filters: { id: existingId },
          payload: {
            status: "processing",
            last_error: null,
          },
        });
        return { receiptId: existingId, dedupeKey, duplicate: false as const };
      }

      return { receiptId: null, dedupeKey, duplicate: true as const };
    }

    throw error;
  }
}

type ExistingWebhookReceipt = {
  receiptId: string;
  dedupeKey: string;
  duplicate: false;
};

async function syncLeelooWebhookEventWithReceipt(
  event: LeelooWebhookEvent,
  existingReceipt?: ExistingWebhookReceipt,
) {
  const type = cleanString(event.type, 50)?.toUpperCase();
  const data = event.data && typeof event.data === "object" && !Array.isArray(event.data)
    ? (event.data as LeelooWebhookData)
    : null;

  if (!type || !data) {
    throw new Error("Invalid Leeloo webhook event");
  }

  if (!supportedEventTypes.has(type)) {
    return { ok: true, ignored: true, type };
  }

  const accountId = cleanString(data.account_id, 100);

  if (!accountId) {
    throw new Error(`Leeloo ${type} event does not contain account_id`);
  }

  const receipt = existingReceipt ?? await createWebhookReceipt(type, data);

  if (receipt.duplicate) {
    return { ok: true, duplicate: true, type };
  }

  try {
    const person = await getLeelooPersonByAccountId(accountId);
    const channel = incomingChannel(person, data, accountId);
    const ticket = quizTicket(type, data);
    const confirmed = ticket ? await confirmQuiz(ticket, data, person, accountId, channel) : null;
    if (typeof confirmed === "string") {
      // The transaction already recorded the channel, attribution and single history event.
      const [, clientId, target] = confirmed.split(":");
      const leadId = target || null;
      await saveLeelooMapping({ accountId, clientId, data, person });
      await updateSupabaseRows({
        table: "integration_webhook_events", filters: { id: receipt.receiptId },
        payload: { client_id: clientId, lead_id: leadId, status: "processed",
          processed_at: new Date().toISOString(), last_error: null, payload: event },
      });
      return { ok: true, duplicate: false, type, clientId, leadId };
    }
    // A header click can use the same LGT as the quiz. Without a ticket,
    // a profile TX or a single open lead does not establish a match.
    const unboundProduct = type === "SUBSCRIBE" && !confirmed && !cleanString(data.crm_lead_id) &&
      !quizReference(data.custom_fields) && process.env.TIMBERX_QUIZ_CONFIRM === "1" &&
      (data.leadgentool_id === "6b200ea38542103b4aa2f647" ||
       data.leadgentool_id === "6b2020f075b7005998c8b5e3" ||
       data.leadgentool_id === "6b2ce0dab4497a00b80973fc" ||
       data.leadgentool_id === "6b2ce1305e2b4d7ecc7701d2" ||
       data.leadgentool_id === "6b154a15adaddbe301a688d3" ||
       data.leadgentool_id === "6b216c3769841f0feb6bc394");
    const profileOnly = type === "SUBSCRIBE" && !confirmed && process.env.TIMBERX_QUIZ_CONFIRM === "1" &&
      !cleanString(data.crm_lead_id) && !quizReference(data.custom_fields) &&
      quizReference(person.custom_fields)?.startsWith("Q-");
    // A customer's message or a stale profile may mention an unrelated TX code.
    const explicitLeadPublicId = type === "SUBSCRIBE" && !profileOnly && !unboundProduct
      ? confirmed?.publicId ?? getLeadPublicId(data, person.custom_fields)
      : null;
    const explicitLead = confirmed ?? (explicitLeadPublicId
      ? await findLeadByPublicId(explicitLeadPublicId)
      : null);
    let mappedClientId = await findMappedClient(accountId);
    if (process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1") {
      if (!person.id || !person.accounts?.some(a => a.account_id === accountId)) {
        throw new Error("Unconfirmed Leeloo channel owner");
      }
      if (!mappedClientId) {
        const owners = await selectSupabaseRows({
          table: "leeloo_communication_channels", select: "client_id", filters: { person_id: person.id },
        });
        const clients = new Set(owners.map(row => cleanString(row.client_id)).filter(Boolean));
        if (clients.size > 1) throw new Error("Ambiguous Leeloo client");
        mappedClientId = [...clients][0] ?? null;
      }
      if (mappedClientId && explicitLead && mappedClientId !== explicitLead.clientId) {
        throw new Error("Channel and application belong to different clients");
      }
    }
    if (profileOnly) {
      throw new Error("Missing event-specific quiz reference");
    }
    const resolvedClient = explicitLead
      ? { clientId: explicitLead.clientId, lead: explicitLead }
      : mappedClientId
        ? { clientId: mappedClientId, lead: null }
        : await resolveClient({ data, person });

    await saveLeelooMapping({
      accountId,
      clientId: resolvedClient.clientId,
      data,
      person,
    });

    const lead = unboundProduct ? null : resolvedClient.lead ??
      await resolveConversationLead(resolvedClient.clientId, type, channel);

    if (lead) {
      await insertSupabaseRow({
        table: "lead_events",
        payload: {
          client_id: resolvedClient.clientId,
          lead_id: lead.id,
          event_type: type === "SUBSCRIBE" ? "leeloo_subscribed" : "message_received",
          channel,
          metadata: {
            provider: "leeloo",
            leeloo_event_type: type,
            leeloo_account_id: accountId,
            leeloo_person_id: person.id ?? null,
            text: cleanString(data.text, 2000),
            webhook_created_at: cleanString(data.created_at, 100),
            dedupe_key: receipt.dedupeKey,
          },
        },
      });
    }

    if (type === "INCOME_MESSAGE" && person.id) {
      try {
        await syncLeelooChatHistory({
          clientId: resolvedClient.clientId,
          accountId,
          personId: person.id,
        });
      } catch (error) {
        console.error("Leeloo chat history sync after webhook failed", error);
      }
    }

    const fileUrl = cleanString(data.file_url, 2000);
    if (type === "INCOME_MESSAGE" && fileUrl) {
      try {
        await importLeelooAttachment({
          clientId: resolvedClient.clientId,
          fileUrl,
          createdAt: cleanString(data.created_at, 100),
        });
      } catch (error) {
        console.error("Leeloo attachment import after webhook failed", error);
      }
    }

    await updateSupabaseRows({
      table: "integration_webhook_events",
      filters: { id: receipt.receiptId },
      payload: {
        client_id: resolvedClient.clientId,
        lead_id: lead?.id ?? null,
        status: "processed",
        processed_at: new Date().toISOString(),
        last_error: null,
        payload: lead
          ? event
          : {
              ...event,
              resolution: {
                status: "client_linked",
                explicit_lead_public_id: explicitLeadPublicId,
                reason: type === "SUBSCRIBE" ? "subscribe_does_not_create_lead" : "lead_not_resolved",
              },
            },
      },
    });

    return {
      ok: true,
      duplicate: false,
      type,
      clientId: resolvedClient.clientId,
      leadId: lead?.id ?? null,
    };
  } catch (error) {
    await updateSupabaseRows({
      table: "integration_webhook_events",
      filters: { id: receipt.receiptId },
      payload: {
        status: "failed",
        last_error: error instanceof Error ? error.message.slice(0, 1000) : "Unknown sync error",
      },
    });
    throw error;
  }
}

export async function syncLeelooWebhookEvent(event: LeelooWebhookEvent) {
  return syncLeelooWebhookEventWithReceipt(event);
}

export async function retryLeelooWebhookEvent(receiptId: unknown) {
  const cleanReceiptId = cleanString(receiptId, 100);

  if (!cleanReceiptId) {
    throw new Error("Leeloo webhook receipt id is required");
  }

  const rows = await selectSupabaseRows({
    table: "integration_webhook_events",
    select: "id,provider,status,dedupe_key,payload",
    filters: { id: cleanReceiptId },
    limit: 1,
  });
  const row = rows[0];

  if (!row || row.provider !== "leeloo") {
    throw new Error("Leeloo webhook receipt was not found");
  }

  if (row.status !== "failed") {
    throw new Error("Only failed Leeloo webhook receipts can be retried");
  }

  const payload = row.payload;
  const dedupeKey = cleanString(row.dedupe_key, 100);

  if (!dedupeKey || !payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Leeloo webhook receipt payload is invalid");
  }

  await updateSupabaseRows({
    table: "integration_webhook_events",
    filters: { id: cleanReceiptId },
    payload: {
      status: "processing",
      last_error: null,
    },
  });

  return syncLeelooWebhookEventWithReceipt(payload as LeelooWebhookEvent, {
    receiptId: cleanReceiptId,
    dedupeKey,
    duplicate: false,
  });
}
