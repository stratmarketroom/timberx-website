import "server-only";

import { createHash } from "node:crypto";
import { createLeadPublicId, findLeadByPublicId } from "@/lib/lead-system/leads";
import {
  insertSupabaseRow,
  selectSupabaseRows,
  updateSupabaseRows,
} from "@/lib/lead-system/supabase-rest";
import { getLeelooPersonByAccountId, type LeelooPerson } from "./leeloo";
import { syncLeelooChatHistory } from "./leeloo-chat-sync";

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
    await insertSupabaseRow({
      table: "client_contacts",
      payload: {
        client_id: clientId,
        contact_type: contactType,
        contact_value: contactValue,
        label,
        is_primary: isPrimary,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (!message.includes("duplicate key")) {
      throw error;
    }
  }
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
  const username = getTelegramUsername(data);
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
}: {
  clientId: string;
  lead: Awaited<ReturnType<typeof findLeadByPublicId>>;
  eventType: string;
}) {
  if (lead) {
    return lead;
  }

  const rows = await selectSupabaseRows({
    table: "leads",
    select: "id,public_id,client_id,source_page,source_cta,product_interest,project_type",
    filters: { client_id: clientId },
    order: "created_at.desc",
    limit: 1,
  });
  const existing = rows[0];

  if (typeof existing?.id === "string" && typeof existing.client_id === "string") {
    return {
      id: existing.id,
      publicId: typeof existing.public_id === "string" ? existing.public_id : "",
      clientId: existing.client_id,
      sourcePage: typeof existing.source_page === "string" ? existing.source_page : null,
      sourceCta: typeof existing.source_cta === "string" ? existing.source_cta : null,
      productInterest:
        typeof existing.product_interest === "string" ? existing.product_interest : null,
      projectType: typeof existing.project_type === "string" ? existing.project_type : null,
    };
  }

  const created = await insertSupabaseRow({
    table: "leads",
    payload: {
      public_id: await createLeadPublicId(),
      client_id: clientId,
      source_page: "leeloo",
      source_cta: eventType.toLowerCase(),
      initial_channel: "telegram",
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
  const account = person.accounts?.find((item) => item.account_id === accountId) ?? person.accounts?.[0];
  const payload = {
    client_id: clientId,
    person_id: cleanString(person.id, 100) ?? accountId,
    communication_channel_id: cleanString(account?.connection_id, 100) ?? accountId,
    channel_type: cleanString(account?.from, 50)?.toLowerCase() ?? cleanString(data.from, 50)?.toLowerCase(),
    display_name: cleanString(person.name, 200) ?? cleanString(data.account_name, 200),
    is_primary: true,
    last_synced_at: new Date().toISOString(),
  };
  const existingRows = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "id",
    filters: { account_id: accountId },
    limit: 1,
  });
  const existingId = existingRows[0]?.id;

  if (typeof existingId === "string") {
    await updateSupabaseRows({
      table: "leeloo_communication_channels",
      filters: { id: existingId },
      payload,
    });
    return;
  }

  await insertSupabaseRow({
    table: "leeloo_communication_channels",
    payload: {
      account_id: accountId,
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

export async function syncLeelooWebhookEvent(event: LeelooWebhookEvent) {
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

  const receipt = await createWebhookReceipt(type, data);

  if (receipt.duplicate) {
    return { ok: true, duplicate: true, type };
  }

  try {
    const mappedClientId = await findMappedClient(accountId);
    const person = await getLeelooPersonByAccountId(accountId);
    const explicitLeadPublicId = getLeadPublicId(data, person.custom_fields);
    const explicitLead = explicitLeadPublicId
      ? await findLeadByPublicId(explicitLeadPublicId)
      : null;
    const resolvedClient = explicitLead
      ? { clientId: explicitLead.clientId, lead: explicitLead }
      : mappedClientId
        ? { clientId: mappedClientId, lead: null }
        : await resolveClient({ data, person });
    const lead = await ensureLead({
      clientId: resolvedClient.clientId,
      lead: resolvedClient.lead,
      eventType: type,
    });

    await saveLeelooMapping({
      accountId,
      clientId: resolvedClient.clientId,
      data,
      person,
    });

    await insertSupabaseRow({
      table: "lead_events",
      payload: {
        client_id: resolvedClient.clientId,
        lead_id: lead.id,
        event_type: type === "SUBSCRIBE" ? "leeloo_subscribed" : "message_received",
        channel: "telegram",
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

    if (type === "INCOME_MESSAGE" && person.id) {
      try {
        await syncLeelooChatHistory({
          clientId: resolvedClient.clientId,
          leadId: lead.id,
          accountId,
          personId: person.id,
        });
      } catch (error) {
        console.error("Leeloo chat history sync after webhook failed", error);
      }
    }

    await updateSupabaseRows({
      table: "integration_webhook_events",
      filters: { id: receipt.receiptId },
      payload: {
        client_id: resolvedClient.clientId,
        lead_id: lead.id,
        status: "processed",
        processed_at: new Date().toISOString(),
        last_error: null,
      },
    });

    return {
      ok: true,
      duplicate: false,
      type,
      clientId: resolvedClient.clientId,
      leadId: lead.id,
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
