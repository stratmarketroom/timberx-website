import "server-only";

import { createHash } from "node:crypto";
import { createLeadPublicId, findLeadByPublicId } from "@/lib/lead-system/leads";
import {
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
const openLeadStatuses = new Set(["new", "in_progress", "qualified", "proposal_sent"]);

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

function getLeadPublicId(data: LeelooWebhookData, customFields: unknown) {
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
  const leadPublicId = getLeadPublicId(data, person.custom_fields);
  const lead = leadPublicId ? await findLeadByPublicId(leadPublicId) : null;
  const username = incomingChannel(person, data, String(data.account_id)) === "telegram" ? getTelegramUsername(data) : null;
  const clientId =
    lead?.clientId ??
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

  return { clientId, lead };
}

async function ensureLead({
  clientId,
  lead,
  eventType,
  channel,
}: {
  clientId: string;
  lead: Awaited<ReturnType<typeof findLeadByPublicId>>;
  eventType: string;
  channel: string;
}) {
  if (lead) {
    return lead;
  }

  const created = await insertSupabaseRow({
    table: "leads",
    payload: {
      public_id: await createLeadPublicId(),
      client_id: clientId,
      source_page: "leeloo",
      source_cta: eventType.toLowerCase(),
      initial_channel: channel,
      status: "new",
      priority: "warm",
    },
  });
  const createdLead = created[0];

  if (typeof createdLead?.id !== "string") {
    throw new Error("Supabase did not return created Leeloo lead id");
  }

  return {
    id: createdLead.id,
    publicId: typeof createdLead.public_id === "string" ? createdLead.public_id : "",
    clientId,
    sourcePage: "leeloo",
    sourceCta: eventType.toLowerCase(),
    productInterest: null,
    projectType: null,
  };
}

async function findOpenLeads(clientId: string) {
  const rows = await selectSupabaseRows({
    table: "leads",
    select: "id,public_id,client_id,source_page,source_cta,product_interest,project_type,status,archived_at",
    filters: { client_id: clientId },
    order: "created_at.desc",
    limit: 20,
  });

  return rows
    .filter(
      (row) =>
        row.archived_at == null &&
        typeof row.status === "string" &&
        openLeadStatuses.has(row.status),
    )
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      publicId: typeof row.public_id === "string" ? row.public_id : "",
      clientId: typeof row.client_id === "string" ? row.client_id : "",
      sourcePage: typeof row.source_page === "string" ? row.source_page : null,
      sourceCta: typeof row.source_cta === "string" ? row.source_cta : null,
      productInterest: typeof row.product_interest === "string" ? row.product_interest : null,
      projectType: typeof row.project_type === "string" ? row.project_type : null,
    }))
    .filter((lead) => lead.id && lead.clientId);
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
    const explicitLeadPublicId = getLeadPublicId(data, person.custom_fields);
    const explicitLead = explicitLeadPublicId
      ? await findLeadByPublicId(explicitLeadPublicId)
      : null;
    const channel = incomingChannel(person, data, accountId);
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

    let lead = resolvedClient.lead;

    if (!lead) {
      const openLeads = await findOpenLeads(resolvedClient.clientId);

      lead = openLeads.length === 1
        ? openLeads[0]
        : null;

      if (type === "INCOME_MESSAGE" && openLeads.length === 0) {
        lead = await ensureLead({
          clientId: resolvedClient.clientId,
          lead: null,
          eventType: type,
          channel,
        });
      }
    }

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
