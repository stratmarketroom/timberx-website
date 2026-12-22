import "server-only";
import { activeContactFilters } from "./contact-visibility";

import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";

type Row = Record<string, unknown>;

export type AdminMergeContact = {
  id: string;
  type: string;
  value: string;
  label: string | null;
  isPrimary: boolean;
};

export type AdminMergeLead = {
  id: string;
  publicId: string;
  status: string;
  productInterest: string | null;
  location: string | null;
  isArchived: boolean;
  createdAt: string;
};

export type AdminMergeChannel = {
  id: string;
  accountId: string;
  personId: string;
  channelType: string | null;
  displayName: string | null;
};

export type AdminMergeClient = {
  id: string;
  publicId: string;
  name: string | null;
  company: string | null;
  clientType: string | null;
  clientTypeOther: string | null;
  relationshipStatus: string | null;
  relationshipStatusOther: string | null;
  createdAt: string;
  contacts: AdminMergeContact[];
  leads: AdminMergeLead[];
  channels: AdminMergeChannel[];
};

export type AdminDuplicateCandidate = {
  leftClientId: string;
  rightClientId: string;
  strength: "strong" | "weak";
  reasons: string[];
};

export type AdminMergePreview = {
  left: AdminMergeClient;
  right: AdminMergeClient;
  channelConflicts: string[];
  files: Array<{ clientId: string; leadId: string; fileName: string; createdAt: string }>;
  events: Array<{ clientId: string; leadId: string | null; eventType: string; createdAt: string }>;
  webhooks: Array<{
    clientId: string;
    leadId: string | null;
    eventType: string;
    status: string;
    createdAt: string;
  }>;
  canMerge: boolean;
};

export type AdminClientDuplicateWorkspace = {
  clients: AdminMergeClient[];
  candidates: AdminDuplicateCandidate[];
  preview: AdminMergePreview | null;
};

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function requiredText(value: unknown, label: string) {
  const result = text(value);
  if (!result) throw new Error(`${label} is required`);
  return result;
}

function normalizeText(value: string | null) {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function normalizeContact(type: string, value: string) {
  if (type === "email") return value.trim().toLowerCase();
  if (type === "phone") return value.replace(/\D/g, "");
  return value.trim().toLowerCase().replace(/^@/, "");
}

function inFilter(ids: string[]) {
  return `in.(${ids.map((id) => `"${id.replaceAll('"', '\\"')}"`).join(",")})`;
}

function pairKey(leftId: string, rightId: string) {
  return [leftId, rightId].sort().join(":");
}

function addCandidateReason(
  pairs: Map<string, AdminDuplicateCandidate>,
  leftId: string,
  rightId: string,
  reason: string,
  strength: "strong" | "weak",
) {
  if (leftId === rightId) return;
  const [leftClientId, rightClientId] = [leftId, rightId].sort();
  const key = pairKey(leftClientId, rightClientId);
  const current = pairs.get(key);

  if (current) {
    if (!current.reasons.includes(reason)) current.reasons.push(reason);
    if (strength === "strong") current.strength = "strong";
    return;
  }

  pairs.set(key, { leftClientId, rightClientId, strength, reasons: [reason] });
}

function addGroupedCandidates(
  pairs: Map<string, AdminDuplicateCandidate>,
  groups: Map<string, string[]>,
  reason: (key: string) => string,
  strength: "strong" | "weak",
) {
  for (const [key, clientIds] of groups) {
    const uniqueIds = Array.from(new Set(clientIds));
    for (let left = 0; left < uniqueIds.length; left += 1) {
      for (let right = left + 1; right < uniqueIds.length; right += 1) {
        addCandidateReason(pairs, uniqueIds[left], uniqueIds[right], reason(key), strength);
      }
    }
  }
}

function pushGroup(groups: Map<string, string[]>, key: string, clientId: string) {
  if (!key) return;
  groups.set(key, [...(groups.get(key) ?? []), clientId]);
}

async function loadActiveClients() {
  let clientRows: Row[];

  try {
    clientRows = await selectSupabaseRows({
      table: "clients",
      select:
        "id,public_id,name,company,client_type,client_type_other,relationship_status,relationship_status_other,created_at,merged_into_client_id",
      rawFilters: { merged_into_client_id: "is.null" },
      order: "created_at.desc",
      limit: 1000,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("merged_into_client_id")) throw error;

    clientRows = await selectSupabaseRows({
      table: "clients",
      select:
        "id,public_id,name,company,client_type,client_type_other,relationship_status,relationship_status_other,created_at",
      order: "created_at.desc",
      limit: 1000,
    });
  }
  const clientIds = clientRows.flatMap((row) => (text(row.id) ? [text(row.id) as string] : []));

  if (!clientIds.length) return [];

  const clientFilter = inFilter(clientIds);
  const [contactRows, leadRows, channelRows] = await Promise.all([
    selectSupabaseRows({
      table: "client_contacts",
      select: "id,client_id,contact_type,contact_value,label,is_primary",
      rawFilters: { client_id: clientFilter, ...activeContactFilters() },
      order: "is_primary.desc,created_at.desc",
      limit: 5000,
    }),
    selectSupabaseRows({
      table: "leads",
      select: "id,public_id,client_id,status,product_interest,location,archived_at,created_at",
      rawFilters: { client_id: clientFilter },
      order: "created_at.desc",
      limit: 5000,
    }),
    selectSupabaseRows({
      table: "leeloo_communication_channels",
      select: "id,client_id,account_id,person_id,channel_type,display_name",
      rawFilters: { client_id: clientFilter },
      order: "is_primary.desc,updated_at.desc",
      limit: 1000,
    }),
  ]);

  return clientRows.flatMap((row): AdminMergeClient[] => {
    const id = text(row.id);
    const publicId = text(row.public_id);
    const createdAt = text(row.created_at);
    if (!id || !publicId || !createdAt) return [];

    return [
      {
        id,
        publicId,
        name: text(row.name),
        company: text(row.company),
        clientType: text(row.client_type),
        clientTypeOther: text(row.client_type_other),
        relationshipStatus: text(row.relationship_status),
        relationshipStatusOther: text(row.relationship_status_other),
        createdAt,
        contacts: contactRows.flatMap((contact): AdminMergeContact[] => {
          if (text(contact.client_id) !== id) return [];
          const contactId = text(contact.id);
          const type = text(contact.contact_type);
          const value = text(contact.contact_value);
          if (!contactId || !type || !value) return [];
          return [{ id: contactId, type, value, label: text(contact.label), isPrimary: contact.is_primary === true }];
        }),
        leads: leadRows.flatMap((lead): AdminMergeLead[] => {
          if (text(lead.client_id) !== id) return [];
          const leadId = text(lead.id);
          const leadPublicId = text(lead.public_id);
          const status = text(lead.status);
          const leadCreatedAt = text(lead.created_at);
          if (!leadId || !leadPublicId || !status || !leadCreatedAt) return [];
          return [
            {
              id: leadId,
              publicId: leadPublicId,
              status,
              productInterest: text(lead.product_interest),
              location: text(lead.location),
              isArchived: Boolean(text(lead.archived_at)),
              createdAt: leadCreatedAt,
            },
          ];
        }),
        channels: channelRows.flatMap((channel): AdminMergeChannel[] => {
          if (text(channel.client_id) !== id) return [];
          const channelId = text(channel.id);
          const accountId = text(channel.account_id);
          const personId = text(channel.person_id);
          if (!channelId || !accountId || !personId) return [];
          return [
            {
              id: channelId,
              accountId,
              personId,
              channelType: text(channel.channel_type),
              displayName: text(channel.display_name),
            },
          ];
        }),
      },
    ];
  });
}

function buildCandidates(clients: AdminMergeClient[]) {
  const pairs = new Map<string, AdminDuplicateCandidate>();
  const contactGroups = new Map<string, string[]>();
  const nameGroups = new Map<string, string[]>();
  const companyGroups = new Map<string, string[]>();
  const locationGroups = new Map<string, string[]>();
  const personGroups = new Map<string, string[]>();

  for (const client of clients) {
    pushGroup(nameGroups, normalizeText(client.name), client.id);
    pushGroup(companyGroups, normalizeText(client.company), client.id);
    for (const contact of client.contacts) {
      pushGroup(contactGroups, `${contact.type}:${normalizeContact(contact.type, contact.value)}`, client.id);
    }
    for (const lead of client.leads) pushGroup(locationGroups, normalizeText(lead.location), client.id);
    for (const channel of client.channels) pushGroup(personGroups, channel.personId, client.id);
  }

  for (const [key, ids] of contactGroups) {
    const type = key.split(":", 1)[0];
    const strength = type === "phone" || type === "email" ? "strong" : "weak";
    const label = type === "phone" ? "Однаковий телефон" : type === "email" ? "Однаковий email" : "Однаковий месенджер";
    addGroupedCandidates(pairs, new Map([[key, ids]]), () => label, strength);
  }
  addGroupedCandidates(pairs, nameGroups, () => "Однакове ім’я", "weak");
  addGroupedCandidates(pairs, companyGroups, () => "Однакова компанія", "weak");
  addGroupedCandidates(pairs, locationGroups, () => "Однакова локація", "weak");
  addGroupedCandidates(pairs, personGroups, () => "Один профіль Leeloo", "weak");

  return Array.from(pairs.values()).sort(
    (left, right) =>
      Number(right.strength === "strong") - Number(left.strength === "strong") ||
      right.reasons.length - left.reasons.length,
  );
}

async function loadPreview(left: AdminMergeClient, right: AdminMergeClient): Promise<AdminMergePreview> {
  const clientFilter = inFilter([left.id, right.id]);
  const [fileRows, eventRows, webhookRows] = await Promise.all([
    selectSupabaseRows({
      table: "lead_files",
      select: "client_id,lead_id,file_name,created_at",
      rawFilters: { client_id: clientFilter },
      order: "created_at.desc",
      limit: 500,
    }),
    selectSupabaseRows({
      table: "lead_events",
      select: "client_id,lead_id,event_type,created_at",
      rawFilters: { client_id: clientFilter },
      order: "created_at.desc",
      limit: 500,
    }),
    selectSupabaseRows({
      table: "integration_webhook_events",
      select: "client_id,lead_id,event_type,status,created_at",
      rawFilters: { client_id: clientFilter },
      order: "created_at.desc",
      limit: 500,
    }),
  ]);
  const channelConflicts = left.channels.flatMap((leftChannel) =>
    right.channels
      .filter(
        (rightChannel) =>
          (leftChannel.channelType ?? "") === (rightChannel.channelType ?? "") &&
          leftChannel.accountId !== rightChannel.accountId,
      )
      .map(() => leftChannel.channelType || "невизначений канал"),
  );

  return {
    left,
    right,
    channelConflicts: Array.from(new Set(channelConflicts)),
    files: fileRows.flatMap((row) => {
      const clientId = text(row.client_id);
      const leadId = text(row.lead_id);
      const fileName = text(row.file_name);
      const createdAt = text(row.created_at);
      return clientId && leadId && fileName && createdAt ? [{ clientId, leadId, fileName, createdAt }] : [];
    }),
    events: eventRows.flatMap((row) => {
      const clientId = text(row.client_id);
      const eventType = text(row.event_type);
      const createdAt = text(row.created_at);
      return clientId && eventType && createdAt
        ? [{ clientId, leadId: text(row.lead_id), eventType, createdAt }]
        : [];
    }),
    webhooks: webhookRows.flatMap((row) => {
      const clientId = text(row.client_id);
      const eventType = text(row.event_type);
      const status = text(row.status);
      const createdAt = text(row.created_at);
      return clientId && eventType && status && createdAt
        ? [{ clientId, leadId: text(row.lead_id), eventType, status, createdAt }]
        : [];
    }),
    canMerge: channelConflicts.length === 0,
  };
}

export async function getAdminClientDuplicateWorkspace({
  leftClientId,
  rightClientId,
  query,
}: {
  leftClientId?: string | null;
  rightClientId?: string | null;
  query?: string | null;
} = {}): Promise<AdminClientDuplicateWorkspace> {
  let clients = await loadActiveClients();
  const normalizedQuery = normalizeText(query ?? null);

  if (normalizedQuery) {
    clients = clients.filter((client) =>
      [
        client.name,
        client.company,
        ...client.contacts.map((contact) => contact.value),
        ...client.leads.map((lead) => lead.publicId),
      ]
        .some((value) => normalizeText(value).includes(normalizedQuery)),
    );
  }

  const left = clients.find((client) => client.id === leftClientId) ?? null;
  const right = clients.find((client) => client.id === rightClientId) ?? null;

  return {
    clients,
    candidates: buildCandidates(clients),
    preview: left && right && left.id !== right.id ? await loadPreview(left, right) : null,
  };
}

export type AdminClientMergeResult = {
  ok: boolean;
  target_client_id: string;
  target_client_public_id: string;
  source_client_id: string;
  source_client_public_id: string;
  moved_counts: Record<string, number>;
  archived_duplicate_lead_ids: string[];
  archived_duplicate_lead_count: number;
};

export async function mergeAdminClients({
  targetClientId,
  sourceClientId,
  actor,
  archiveLeadIds,
}: {
  targetClientId: unknown;
  sourceClientId: unknown;
  actor: unknown;
  archiveLeadIds?: unknown[];
}) {
  const targetId = requiredText(targetClientId, "Target client id");
  const sourceId = requiredText(sourceClientId, "Source client id");
  const actorName = requiredText(actor, "Actor");
  if (targetId === sourceId) throw new Error("Clients must be different");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) throw new Error("Supabase server configuration is missing");

  const cleanArchiveLeadIds = (archiveLeadIds ?? []).flatMap((leadId) => {
    const cleanLeadId = text(leadId);
    return cleanLeadId ? [cleanLeadId] : [];
  });

  const response = await fetch(`${url}/rest/v1/rpc/timberx_merge_clients_v2`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      p_target_client_id: targetId,
      p_source_client_id: sourceId,
      p_actor: actorName,
      p_archive_lead_ids: cleanArchiveLeadIds,
    }),
    cache: "no-store",
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Client merge failed: ${response.status} ${responseText}`);
  }

  return JSON.parse(responseText) as AdminClientMergeResult;
}
