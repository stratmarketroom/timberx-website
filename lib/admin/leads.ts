import { kyivTimeZone } from "@/lib/admin/kyiv-time";
import "server-only";
import {listMutation} from "./list-rpc";
import { activeContactFilters, contactSchemaReady, visibleEmail } from "./contact-visibility";
import { contactKey, contactTitle, primaryConflicts, protectedFiles } from "./working-card";
import { checkUploadBatch, maxUploadBytes, uploadExtensions, shareableCategories } from "@/lib/admin/upload-batch";
import { letterFields } from "@/lib/integrations/leeloo-letter";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import {
  buildLeelooChatUrl,
  getLeelooChatMessages,
  getLeelooPersonByAccountId,
  isLeelooEmailChannel,
  isLeelooConfigured,
  parseLeelooChatUrl,
  prepareLeelooMessageText,
  sendLeelooMessage,
  sendLeelooTemplate,
  timberxDocumentTemplateId,
  timberxProposalTemplateId,
  updateLeelooPersonCustomFields,
} from "@/lib/integrations/leeloo";
import { syncLeelooDeal } from "@/lib/integrations/leeloo-deal-sync";
import { syncLeelooChatHistory } from "@/lib/integrations/leeloo-chat-sync";
import {
  recordCrmDealSync,
  syncLeelooClientContext,
  syncLeelooClientContextsForClient,
} from "@/lib/integrations/leeloo-reconciliation";
import {
  canonicalizeProductDirection,
  getProductDirectionFilterValues,
  productDirectionOptions,
} from "@/lib/product-catalog";
import { absoluteUrl } from "@/lib/seo-config";

type SupabaseRow = Record<string, unknown>;

export type AdminContact = {
  id: string;
  type: string;
  value: string;
  label: string | null;
  isPrimary: boolean;
};

export type AdminLead = {
  id: string;
  publicId: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  archivedBy: string | null;
  archiveReason: string | null;
  archiveNote: string | null;
  isArchived: boolean;
  status: string;
  priority: string;
  sourcePage: string | null;
  sourceCta: string | null;
  initialChannel: string;
  productInterest: string | null;
  productInterestOther: string | null;
  projectTitle: string | null;
  projectType: string | null;
  scale: string | null;
  location: string | null;
  timeline: string | null;
  proposalAmount: number | null;
  proposalCurrency: string | null;
  specialTermsValue: number | null;
  specialTermsUnit: string | null;
  wonAmount: number | null;
  wonCurrency: string | null;
  client: {
    id: string;
    publicId: string | null;
    name: string | null;
    company: string | null;
    clientType: string | null;
    clientTypeOther: string | null;
    relationshipStatus: string;
    relationshipStatusOther: string | null;
  };
  contacts: AdminContact[];
  unreadMessageCount: number;
  unresolvedMessageCount: number;
  lastMessageAt: string | null;
  latestEvent: {
    type: string;
    createdAt: string;
    text: string | null;
  } | null;
  quiz: {
    projectTitle: string | null;
    projectSlug: string | null;
    projectCategory: string | null;
    audienceType: string | null;
  } | null;
};

export type AdminUnresolvedLeelooItem = {
  id: string;
  eventType: "INCOME_MESSAGE" | "SUBSCRIBE";
  text: string | null;
  createdAt: string;
  reason: "lead_not_found" | "multiple_open_leads";
  requestedLeadPublicId: string | null;
  chatUrl: string | null;
  client: {
    id: string;
    publicId: string | null;
    name: string | null;
    company: string | null;
  };
  candidateLeads: AdminLead[];
};

export type AdminLeadEvent = {
  id: string;
  type: string;
  channel: string | null;
  sourcePage: string | null;
  sourceCta: string | null;
  createdAt: string;
  metadata: SupabaseRow;
};

export type AdminChatMessage = {
  accountId: string | null;
  channelType?: string | null;
  id: string;
  externalId: string;
  direction: "incoming" | "outgoing";
  messageType: string;
  text: string | null;
  isRead: boolean | null;
  isUnread: boolean;
  createdAt: string;
  rawPayload: SupabaseRow;
};

export type AdminLeadFile = {
  id: string;
  fileName: string;
  fileType: string | null;
  fileSize: number | null;
  storageBucket: string;
  storagePath: string;
  signedUrl: string | null;
  fileCategory: string;
  source: string;
  uploadedBy: string;
  createdAt: string;
  share: AdminFileShare | null;
};

export type AdminFileShare = {
  id: string;
  publicUrl: string;
  status: "active" | "opened" | "expired" | "revoked";
  expiresAt: string;
  revokedAt: string | null;
  openCount: number;
  lastOpenedAt: string | null;
  createdAt: string;
  createdBy: string;
  delivery: AdminFileDelivery | null;
  deliveries: AdminFileDelivery[];
};

export type DocumentRecipient = {
  address: string | null;
  key: string;
  accountId: string;
  personId: string;
  channelType: string;
  label: string;
  email: boolean;
  available: boolean;
};

async function documentRecipients(rows: SupabaseRow[]): Promise<DocumentRecipient[]> {
  const result = await Promise.all(rows.map(async (row) => {
    const accountId = asString(row.account_id);
    const personId = asString(row.person_id);
    const channelType = asString(row.channel_type);
    if (!accountId || !personId || !channelType) return null;
    const email = isLeelooEmailChannel(channelType);
    const name = asString(row.display_name);
    let address: string | null = null;
    try {
      const [event] = await selectRows("integration_webhook_events", new URLSearchParams({
        select: "payload",
        provider: "eq.leeloo",
        "payload->data->>account_id": `eq.${accountId}`,
        [email ? "payload->data->>email" : "payload->data->>username"]: "not.is.null",
        order: "created_at.desc",
        limit: "1",
      }));
      const data = asRecord(asRecord(event?.payload)?.data);
      if (data && (!data.person_id || data.person_id === personId)) {
        const username = asString(data.username);
        address = email ? asString(data.email)?.trim() || null : username ? "@" + username.replace(/^@/, "") : null;
      }
      // Manually linked email channels may not have a subscription event.
      if (email && !address && isLeelooConfigured()) {
        const person = await getLeelooPersonByAccountId(accountId);
        const accounts = person.accounts?.filter(a => isLeelooEmailChannel(a.from ?? ""));
        if (person.id === personId && accounts?.length === 1 && accounts[0].account_id === accountId) {
          address = person.email?.trim() || null;
        }
      }
    } catch {
      console.warn("Could not resolve document recipient", accountId.slice(-6));
    }
    const available = !email || Boolean(address && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address));
    const label = [email ? "Email" : channelType, address || (email ? "Адресу не підтверджено" : null),
      name, !email ? "чат …" + accountId.slice(-6) : null].filter(Boolean).join(" · ");
    const key = createHash("sha256").update(JSON.stringify([accountId, personId, channelType, label])).digest("hex");
    return { key, accountId, personId, channelType, label, email, available, address };
  }));
  return result.filter((item): item is DocumentRecipient => item !== null)
    .sort((a, b) => a.label.localeCompare(b.label, "uk"));
}

export type AdminFileDelivery = {
  textOnly: boolean;
  accountId: string;
  recipient: string;
  id: string;
  status: "queued" | "sent" | "failed";
  messageText: string;
  attemptCount: number;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
};

export type AdminLeadDetails = AdminLead & {
  ownerId: string | null;
  recipients: DocumentRecipient[];
  events: AdminLeadEvent[];
  sentEmails: AdminLeadEvent[];
  fileProtection: ReturnType<typeof protectedFiles>;
  bundles: AdminLeadEvent[];
  bundleTransfers: AdminLeadEvent[];
  chatMessages: AdminChatMessage[];
  files: AdminLeadFile[];
  leelooChat: {
    url: string;
    accountId: string;
    personId: string;
    displayName: string | null;
    channelType: string | null;
    lastSyncedAt: string | null;
  } | null;
  unresolvedLeelooMessages: {
    id: string;
    text: string | null;
    createdAt: string;
    reason: "lead_not_found" | "multiple_open_leads";
    requestedLeadPublicId: string | null;
  }[];
};

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey || serviceRoleKey.includes("PASTE_")) {
    throw new Error("Supabase server configuration is missing");
  }

  return {
    url: url.replace(/\/+$/, ""),
    serviceRoleKey,
  };
}

function getLeadFilesBucket() {
  return process.env.SUPABASE_LEAD_FILES_BUCKET ?? "lead-files";
}

const allowedAdminFileCategories = new Set(shareableCategories);
const clientShareFileCategories = new Set(allowedAdminFileCategories);

function prepareBundle(lead: AdminLeadDetails, form: FormData, actor: string, subject: string) {
  const ids = [...new Set(form.getAll("fileId").map(String))];
  const files = lead.files.filter(f => ids.includes(f.id) && clientShareFileCategories.has(f.fileCategory));
  const days = Number(form.get("days") || 7);
  const token = randomBytes(18).toString("base64url");
  const expiresAt = new Date(Date.now() + (allowedShareDurations.has(days) ? days : 7) * 86400000);
  const url = absoluteUrl(`/files/${token}/`);
  if (ids.length) {
    if (files.length !== ids.length || !allowedShareDurations.has(days) || form.has("share")) {
      return {error: "Склад файлів змінився. Оновіть картку.", results: []};
    }
    const batch = checkUploadBatch(files.map(f => ({name: f.fileName, size: f.fileSize ?? 0})));
    if (batch.error) return {error: batch.error, results: []};
    const date = expiresAt.toLocaleString("uk-UA", {timeZone:kyivTimeZone, dateStyle:"short", timeStyle:"short"});
    const link = {url, label: `Відкрити документи (${ids.length}) · до ${date} за Києвом`};
    const save = () => insertAdminEvent({lead, eventType:"document_bundle", metadata:{
      token, url, actor, subject, expiresAt:expiresAt.toISOString(),
      files: files.map(f => ({id:f.id, name:f.fileName})),
    }});
    return {link, files, save, until:date};
  } else if (form.has("share")) {
    return {error: "Оновіть картку й виберіть файли для комплекту.", results: []};
  }
  return {error:"Виберіть файли для комплекту.", results:[]};
}

export async function createDocumentBundle(publicId:string, form:FormData, actor:string) {
  const lead = await getAdminLeadDetails(publicId);
  if (!lead) throw new Error("Missing lead");
  const bundle = prepareBundle(lead,form,actor,"Комплект документів");
  if (!bundle.save) return {error:bundle.error, url:""};
  await bundle.save();
  return {error:"",url:bundle.link.url};
}

export async function sendBusinessLetter(publicId: string, form: FormData, actor: string) {
  const lead = await getAdminLeadDetails(publicId);
  if (!lead) throw new Error("Missing lead");
  const selected = [...new Set(form.getAll("recipient"))].map(key =>
    lead.recipients.find(r => r.email && r.available && r.key === key));
  const addresses = new Set(selected.map(r => r?.address?.toLowerCase()));
  if (!selected.length || selected.some(r => !r?.address) || addresses.size !== selected.length) {
    return { error: "Перевірте одержувачів і оновіть картку.", results: [] };
  }
  const subject = String(form.get("subject") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const labels = form.getAll("label");
  const links = form.getAll("url").map((url, i) => ({
    url: String(url).trim(), label: String(labels[i] ?? "").trim(),
  })).filter(item => item.url || item.label);
  const bundle = form.has("fileId") || form.has("share") ? prepareBundle(lead,form,actor,subject) : null;
  if (bundle && !bundle.save) return {error:bundle.error,results:[]};

  const files = bundle?.files ?? [];
  let fields;
  try {
    fields = letterFields(subject, body, links, bundle?.link ? {url:bundle.link.url, until:bundle.until} : undefined);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Перевірте лист.", results: [] };
  }
  await bundle?.save?.();
  const results = [];
  for (const recipient of selected) {
    if (!recipient?.address) continue;
    const { address, accountId, personId, key } = recipient;
    let status = "Не вдалося підготувати лист";
    try {
      await updateLeelooPersonCustomFields(personId, fields, { accountId, email: address });
      status = "Leeloo не підтвердила прийняття листа";
      await sendLeelooTemplate(accountId, "6b297d11591777fb7bc8b1ca");
      status = "Передано в Leeloo";
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const code = message.match(/failed: (\d{3})\b/)?.[1];
      if (message === "Document recipient changed") {
        status = "Адреса в Leeloo змінилася. Перевірте одержувача.";
      } else if (message.startsWith("Leeloo person lookup")) {
        status = "Leeloo не підтвердила контакт";
      } else if (message.startsWith("Leeloo custom field update")) {
        status = "Leeloo не прийняла значення полів листа";
        const field = message.match(/custom_fields(?:\[|\.)(\d+)/)?.[1];
        if (field) status += " · поле " + field;
      }
      if (code) status += " · HTTP " + code;
      results.push({ key, address, status, ok: false });
      continue;
    }
    try {
      await insertAdminEvent({ lead, eventType: "business_letter_sent", metadata: {
        actor, address, subject, body, links, files: files.map(f => f.fileName),
      } });
    } catch {
      status += " · не вдалося записати в історію";
    }
    results.push({ key, address, status, ok: true });
  }
  return { error: "", results };
}

function encodeStoragePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function selectRows(table: string, params: URLSearchParams) {
  const { url, serviceRoleKey } = getSupabaseConfig();
  if (table === "client_contacts") {
    for (const [k,v] of Object.entries(activeContactFilters())) params.set(k,v);
  }
  const response = await fetch(`${url}/rest/v1/${table}?${params.toString()}`, {
    method: "GET",
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
    },
    cache: "no-store",
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase admin select failed: ${response.status} ${responseText}`);
  }

  return JSON.parse(responseText) as SupabaseRow[];
}

async function insertRows(table: string, payload: SupabaseRow) {
  const { url, serviceRoleKey } = getSupabaseConfig();
  const response = await fetch(`${url}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase admin insert failed: ${response.status} ${responseText}`);
  }

  return responseText ? (JSON.parse(responseText) as SupabaseRow[]) : [];
}

async function updateRows(table: string, filters: Record<string, string>, payload: SupabaseRow) {
  const { url, serviceRoleKey } = getSupabaseConfig();
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    params.set(key, `eq.${value}`);
  }

  if (table === "client_contacts") {
    for (const [k,v] of Object.entries(activeContactFilters())) params.set(k,v);
  }
  const response = await fetch(`${url}/rest/v1/${table}?${params.toString()}`, {
    method: "PATCH",
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase admin update failed: ${response.status} ${responseText}`);
  }

  return responseText ? (JSON.parse(responseText) as SupabaseRow[]) : [];
}

async function storageRequest(path: string, init: RequestInit = {}) {
  const { url, serviceRoleKey } = getSupabaseConfig();

  return fetch(`${url}/storage/v1${path}`, {
    ...init,
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      ...(init.headers ?? {}),
    },
  });
}

function asString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function asBoolean(value: unknown) {
  return typeof value === "boolean" ? value : false;
}

function asNumber(value: unknown) {
  return typeof value === "number" ? value : null;
}

function asMoneyAmount(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function asRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as SupabaseRow)
    : null;
}

function inFilter(values: string[]) {
  return `in.(${values.join(",")})`;
}

function cleanString(value: unknown, maxLength = 500) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  return trimmed.slice(0, maxLength);
}

function cleanActorName(value: unknown) {
  return cleanString(value, 80) ?? "Менеджер";
}

function cleanRequiredOtherDetail(value: unknown, isRequired: boolean, label: string) {
  const detail = cleanString(value, 220);

  if (isRequired && !detail) {
    throw new Error(`${label} requires clarification`);
  }

  return isRequired ? detail : null;
}

function cleanMoneyAmount(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const normalized = String(value).trim().replace(",", ".");

  if (!normalized) {
    return null;
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Invalid amount");
  }

  return Math.round(amount * 100) / 100;
}

const allowedCurrencies = new Set(["UAH", "EUR", "USD"]);

function cleanCurrency(value: unknown) {
  const currency = cleanString(value, 3)?.toUpperCase() ?? null;

  if (!currency) {
    return null;
  }

  if (!allowedCurrencies.has(currency)) {
    throw new Error("Invalid currency");
  }

  return currency;
}

const allowedSpecialTermsUnits = new Set(["percent", "UAH", "EUR", "USD"]);

function normalizeSpecialTermsUnit(value: unknown) {
  const rawUnit = cleanString(value, 7);

  if (!rawUnit) {
    return null;
  }

  const unit = rawUnit.toLowerCase() === "percent" ? "percent" : rawUnit.toUpperCase();

  if (!allowedSpecialTermsUnits.has(unit)) {
    throw new Error("Invalid special terms unit");
  }

  return unit;
}

function normalizeContactValue(contactType: string, value: string) {
  if (contactType === "email") {
    return value.toLowerCase();
  }

  if (contactType === "phone" || contactType === "viber" || contactType === "whatsapp") {
    const normalized = value.replace(/[^\d+]/g, "");
    return normalized.startsWith("+") ? normalized : `+${normalized}`;
  }

  return value;
}

function sanitizeFileName(value: string) {
  const fallback = "file";
  const cleaned = value
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 140);

  return cleaned || fallback;
}

function getFileExtension(value: string) {
  const match = value.toLowerCase().match(/\.([a-z0-9]+)$/);

  return match?.[1] ?? null;
}

function createPublicId(prefix: "TX" | "TXC") {
  const timestamp = new Date().toISOString().replace(/\D/g, "").slice(2, 17);
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${timestamp}${suffix}`;
}

async function createLeadPublicId() {
  const params = new URLSearchParams({
    select: "public_id",
    limit: "1000",
  });
  const rows = await selectRows("leads", params);
  const maxNumber = rows.reduce((max, row) => {
    const publicId = asString(row.public_id) ?? "";
    const match = publicId.match(/^TX-(\d+)$/);

    return match ? Math.max(max, Number(match[1])) : max;
  }, 1000);

  return `TX-${maxNumber + 1}`;
}

function createLeadParams(searchParams: AdminLeadSearchParams) {
  const params = new URLSearchParams({
    select:
      "id,public_id,client_id,source_page,source_cta,initial_channel,product_interest,product_interest_other,project_title,project_type,scale,location,timeline,status,priority,proposal_amount,proposal_currency,special_terms_value,special_terms_unit,won_amount,won_currency,archived_at,archived_by,archive_reason,archive_note,created_at,updated_at,clients!inner(id,public_id,name,company,client_type,client_type_other,relationship_status,relationship_status_other)",
    order: "created_at.desc",
    limit: "50",
  });

  params.set("archived_at", searchParams.archive === "archived" ? "not.is.null" : "is.null");

  if (searchParams.status) {
    params.set("status", `eq.${searchParams.status}`);
  }

  if (searchParams.priority) {
    params.set("priority", `eq.${searchParams.priority}`);
  }

  if (searchParams.channel) {
    params.set("initial_channel", `eq.${searchParams.channel}`);
  }

  if (searchParams.direction) {
    const directionValues = getProductDirectionFilterValues(searchParams.direction);

    if (directionValues.length === 1) {
      params.set("product_interest", `eq.${directionValues[0]}`);
    } else if (directionValues.length > 1) {
      params.set(
        "product_interest",
        `in.(${directionValues.map((value) => `"${value}"`).join(",")})`,
      );
    }
  }

  if (searchParams.clientType) {
    params.set("clients.client_type", `eq.${searchParams.clientType}`);
  }

  if (searchParams.relationshipStatus) {
    params.set("clients.relationship_status", `eq.${searchParams.relationshipStatus}`);
  }

  return params;
}

function normalizeContact(row: SupabaseRow): AdminContact | null {
  const id = asString(row.id);
  const type = asString(row.contact_type);
  const value = asString(row.contact_value);

  if (!id || !type || !value) {
    return null;
  }

  return {
    id,
    type,
    value,
    label: asString(row.label),
    isPrimary: asBoolean(row.is_primary),
  };
}

function normalizeEvent(row: SupabaseRow) {
  const leadId = asString(row.lead_id);
  const eventType = asString(row.event_type);
  const createdAt = asString(row.created_at);

  if (!leadId || !eventType || !createdAt) {
    return null;
  }

  const metadata = asRecord(row.metadata) ?? {};

  return {
    leadId,
    type: eventType,
    createdAt,
    metadata,
  };
}

function normalizeFullEvent(row: SupabaseRow): AdminLeadEvent | null {
  const id = asString(row.id);
  const type = asString(row.event_type);
  const createdAt = asString(row.created_at);

  if (!id || !type || !createdAt) {
    return null;
  }

  return {
    id,
    type,
    channel: asString(row.channel),
    sourcePage: asString(row.source_page),
    sourceCta: asString(row.source_cta),
    createdAt,
    metadata: asRecord(row.metadata) ?? {},
  };
}

function normalizeChatMessage(row: SupabaseRow): AdminChatMessage | null {
  const id = asString(row.id);
  const externalId = asString(row.external_message_id);
  const direction = asString(row.direction);
  const messageType = asString(row.message_type);
  const createdAt = asString(row.message_created_at);

  if (
    !id ||
    !externalId ||
    (direction !== "incoming" && direction !== "outgoing") ||
    !messageType ||
    !createdAt
  ) {
    return null;
  }

  return {
    id,
    externalId,
    accountId: asString(row.account_id),
    direction,
    messageType,
    text: asString(row.text),
    isRead: typeof row.is_read === "boolean" ? row.is_read : null,
    isUnread: false,
    createdAt,
    rawPayload: asRecord(row.raw_payload) ?? {},
  };
}

function normalizeFile(row: SupabaseRow): AdminLeadFile | null {
  const id = asString(row.id);
  const fileName = asString(row.file_name);
  const storageBucket = asString(row.storage_bucket);
  const storagePath = asString(row.storage_path);
  const fileCategory = asString(row.file_category);
  const source = asString(row.source);
  const uploadedBy = asString(row.uploaded_by);
  const createdAt = asString(row.created_at);

  if (
    !id ||
    !fileName ||
    !storageBucket ||
    !storagePath ||
    !fileCategory ||
    !source ||
    !uploadedBy ||
    !createdAt
  ) {
    return null;
  }

  return {
    id,
    fileName,
    fileType: asString(row.file_type),
    fileSize: asNumber(row.file_size),
    storageBucket,
    storagePath,
    signedUrl: null,
    fileCategory,
    source,
    uploadedBy,
    createdAt,
    share: null,
  };
}

function normalizeAdminFileShare(
  row: SupabaseRow | undefined,
  deliveries: AdminFileDelivery[],
): AdminFileShare | null {
  if (!row) {
    return null;
  }

  const id = asString(row.id);
  const token = asString(row.token);
  const expiresAt = asString(row.expires_at);
  const createdAt = asString(row.created_at);
  const createdBy = asString(row.created_by);

  if (!id || !token || !expiresAt || !createdAt || !createdBy) {
    return null;
  }

  const revokedAt = asString(row.revoked_at);
  const openCount = asNumber(row.open_count) ?? 0;
  const status = revokedAt
    ? "revoked"
    : new Date(expiresAt).getTime() <= Date.now()
      ? "expired"
      : openCount > 0
        ? "opened"
        : "active";

  return {
    id,
    publicUrl: absoluteUrl(`/d/${token}/`),
    status,
    expiresAt,
    revokedAt,
    openCount,
    lastOpenedAt: asString(row.last_opened_at),
    createdAt,
    createdBy,
    delivery: deliveries.find(item => item.status === "queued") ??
      deliveries.find(item => item.status === "sent") ?? deliveries[0] ?? null,
    deliveries,
  };
}

function normalizeAdminFileDelivery(row: SupabaseRow | undefined): AdminFileDelivery | null {
  if (!row) {
    return null;
  }

  const id = asString(row.id);
  const status = asString(row.status);
  const messageText = asString(row.message_text);
  const createdAt = asString(row.created_at);

  if (
    !id ||
    !messageText ||
    !createdAt ||
    (status !== "queued" && status !== "sent" && status !== "failed")
  ) {
    return null;
  }

  return {
    id,
    status,
    messageText,
    textOnly: row.text_only === true,
    accountId: asString(row.account_id) ?? "",
    recipient: asString(row.recipient) ?? "Одержувача не встановлено",
    attemptCount: asNumber(row.attempt_count) ?? 1,
    lastError: asString(row.last_error),
    sentAt: asString(row.sent_at),
    createdAt,
  };
}

function leelooApiMessageContainsSecurePath(message: Record<string, unknown>, securePath: string) {
  return typeof message.text === "string" && message.text.includes(securePath);
}

async function waitForLeelooMessagePath(
  accountId: string,
  securePath: string,
  sentAfter: Date,
) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const history = await getLeelooChatMessages({
      communicationChannelId: accountId,
      limit: 100,
    });

    if (
      history.messages.some((message) => {
        const createdAt = typeof message.createdAt === "string"
          ? new Date(message.createdAt).getTime()
          : Number.NaN;

        return (
          Number.isFinite(createdAt) &&
          createdAt >= sentAfter.getTime() &&
          leelooApiMessageContainsSecurePath(message, securePath)
        );
      })
    ) {
      return true;
    }

    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  return false;
}

async function ensureLeadFilesBucket() {
  const bucket = getLeadFilesBucket();
  const existingBucketResponse = await storageRequest(`/bucket/${encodeURIComponent(bucket)}`, {
    method: "GET",
    cache: "no-store",
  });

  if (existingBucketResponse.ok) {
    return bucket;
  }

  const responseText = await existingBucketResponse.text();
  const bucketWasNotFound =
    existingBucketResponse.status === 404 ||
    (existingBucketResponse.status === 400 && responseText.toLowerCase().includes("bucket not found"));

  if (!bucketWasNotFound) {
    throw new Error(`Supabase storage bucket check failed: ${existingBucketResponse.status} ${responseText}`);
  }

  const createBucketResponse = await storageRequest("/bucket", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: bucket,
      name: bucket,
      public: false,
    }),
  });

  if (!createBucketResponse.ok && createBucketResponse.status !== 409) {
    const responseText = await createBucketResponse.text();
    throw new Error(`Supabase storage bucket create failed: ${createBucketResponse.status} ${responseText}`);
  }

  return bucket;
}

async function createSignedStorageUrl(bucket: string, path: string) {
  const response = await storageRequest(
    `/object/sign/${encodeURIComponent(bucket)}/${encodeStoragePath(path)}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ expiresIn: 60 * 60 }),
      cache: "no-store",
    },
  );
  const responseText = await response.text();

  if (!response.ok) {
    return null;
  }

  const payload = JSON.parse(responseText) as { signedURL?: string; signedUrl?: string };
  const signedPath = payload.signedURL ?? payload.signedUrl;

  if (!signedPath) {
    return null;
  }

  if (signedPath.startsWith("http")) {
    return signedPath;
  }

  const { url } = getSupabaseConfig();
  return `${url}/storage/v1${signedPath}`;
}

async function deleteStorageObject(bucket: string, path: string) {
  const response = await storageRequest(
    `/object/${encodeURIComponent(bucket)}/${encodeStoragePath(path)}`,
    {
      method: "DELETE",
    },
  );
  const responseText = await response.text();

  if (!response.ok && response.status !== 404) {
    throw new Error(`Supabase storage delete failed: ${response.status} ${responseText}`);
  }
}

export type AdminLeadSearchParams = {
  status?: string;
  priority?: string;
  channel?: string;
  direction?: string;
  clientType?: string;
  relationshipStatus?: string;
  q?: string;
  archive?: "active" | "archived";
};

export async function getAdminLeads(searchParams: AdminLeadSearchParams = {}) {
  const leadRows = await selectRows("leads", createLeadParams(searchParams));
  const clientIds = Array.from(
    new Set(leadRows.map((row) => asString(row.client_id)).filter(Boolean)),
  ) as string[];
  const leadIds = Array.from(
    new Set(leadRows.map((row) => asString(row.id)).filter(Boolean)),
  ) as string[];

  const contactRows = clientIds.length
    ? await selectRows(
        "client_contacts",
        new URLSearchParams({
          select: "id,client_id,contact_type,contact_value,label,is_primary,created_at",
          client_id: inFilter(clientIds),
          order: "is_primary.desc,created_at.desc",
        }),
      )
    : [];

  const eventRows = leadIds.length
    ? await selectRows(
        "lead_events",
        new URLSearchParams({
          select: "id,lead_id,event_type,metadata,created_at",
          lead_id: inFilter(leadIds),
          order: "created_at.desc",
          limit: "300",
        }),
      )
    : [];

  const channelRows = clientIds.length
    ? await selectRows(
        "leeloo_communication_channels",
        new URLSearchParams({
          select: "client_id,account_id,last_seen_at,is_primary,updated_at",
          client_id: inFilter(clientIds),
          order: "is_primary.desc,updated_at.desc",
        }),
      )
    : [];

  const messageRows = clientIds.length
    ? await selectRows(
        "leeloo_chat_messages",
        new URLSearchParams({
          select: "client_id,account_id,direction,is_read,message_created_at",
          client_id: inFilter(clientIds),
          order: "message_created_at.desc",
          limit: "5000",
        }),
      )
    : [];

  const contactsByClient = new Map<string, AdminContact[]>();

  for (const row of contactRows) {
    const clientId = asString(row.client_id);
    const contact = normalizeContact(row);

    if (!clientId || !contact) {
      continue;
    }

    contactsByClient.set(clientId, [...(contactsByClient.get(clientId) ?? []), contact]);
  }

  const eventsByLead = new Map<string, NonNullable<ReturnType<typeof normalizeEvent>>[]>();

  for (const row of eventRows) {
    const event = normalizeEvent(row);

    if (!event) {
      continue;
    }

    eventsByLead.set(event.leadId, [...(eventsByLead.get(event.leadId) ?? []), event]);
  }

  const communicationByClient = new Map<
    string,
    { unreadMessageCount: number; lastMessageAt: string | null }
  >();
  const lastSeenByClient = new Map<string, string | null>();
  const seenKey = (clientId: string, row: SupabaseRow) =>
    process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1"
      ? JSON.stringify([clientId, row.account_id])
      : clientId;

  for (const row of channelRows) {
    const clientId = asString(row.client_id);

    if (clientId && !lastSeenByClient.has(seenKey(clientId, row))) {
      lastSeenByClient.set(seenKey(clientId, row), asString(row.last_seen_at));
    }
  }

  for (const row of messageRows) {
    const messageClientId = asString(row.client_id);
    const createdAt = asString(row.message_created_at);

    if (!messageClientId) {
      continue;
    }

    const current = communicationByClient.get(messageClientId) ?? {
      unreadMessageCount: 0,
      lastMessageAt: null,
    };
    const lastSeenAt = lastSeenByClient.get(seenKey(messageClientId, row)) ?? null;

    if (!current.lastMessageAt && createdAt) {
      current.lastMessageAt = createdAt;
    }

    if (
      row.direction === "incoming" &&
      createdAt &&
      (!lastSeenAt || new Date(createdAt).getTime() > new Date(lastSeenAt).getTime())
    ) {
      current.unreadMessageCount += 1;
    }

    communicationByClient.set(messageClientId, current);
  }

  const leads = leadRows
    .map((row): AdminLead | null => {
      const id = asString(row.id);
      const publicId = asString(row.public_id);
      const clientId = asString(row.client_id);
      const createdAt = asString(row.created_at);
      const updatedAt = asString(row.updated_at);
      const status = asString(row.status);
      const priority = asString(row.priority);

      if (!id || !publicId || !clientId || !createdAt || !updatedAt || !status || !priority) {
        return null;
      }

      const client = asRecord(row.clients);
      const leadEvents = eventsByLead.get(id) ?? [];
      const latestEvent = leadEvents[0] ?? null;
      const quizEvent = leadEvents.find((event) => event.type === "quiz_submitted") ?? null;
      const communication = communicationByClient.get(clientId) ?? {
        unreadMessageCount: 0,
        lastMessageAt: null,
      };

      return {
        id,
        publicId,
        createdAt,
        updatedAt,
        archivedAt: asString(row.archived_at),
        archivedBy: asString(row.archived_by),
        archiveReason: asString(row.archive_reason),
        archiveNote: asString(row.archive_note),
        isArchived: Boolean(asString(row.archived_at)),
        status,
        priority,
        sourcePage: asString(row.source_page),
        sourceCta: asString(row.source_cta),
        initialChannel: asString(row.initial_channel) ?? "site",
        productInterest: asString(row.product_interest),
        productInterestOther: asString(row.product_interest_other),
        projectTitle: asString(row.project_title),
        projectType: asString(row.project_type),
        scale: asString(row.scale),
        location: asString(row.location),
        timeline: asString(row.timeline),
        proposalAmount: asMoneyAmount(row.proposal_amount),
        proposalCurrency: asString(row.proposal_currency),
        specialTermsValue: asMoneyAmount(row.special_terms_value),
        specialTermsUnit: asString(row.special_terms_unit),
        wonAmount: asMoneyAmount(row.won_amount),
        wonCurrency: asString(row.won_currency),
        client: {
          id: clientId,
          publicId: asString(client?.public_id),
          name: asString(client?.name),
          company: asString(client?.company),
          clientType: asString(client?.client_type),
          clientTypeOther: asString(client?.client_type_other),
          relationshipStatus: asString(client?.relationship_status) ?? "regular",
          relationshipStatusOther: asString(client?.relationship_status_other),
        },
        contacts: contactsByClient.get(clientId) ?? [],
        unreadMessageCount: communication.unreadMessageCount,
        unresolvedMessageCount: 0,
        lastMessageAt: communication.lastMessageAt,
        latestEvent: latestEvent
          ? {
              type: latestEvent.type,
              createdAt: latestEvent.createdAt,
              text: asString(latestEvent.metadata.text),
            }
          : null,
        quiz: quizEvent
          ? {
              projectTitle: asString(quizEvent.metadata.project_title),
              projectSlug: asString(quizEvent.metadata.project_slug),
              projectCategory: asString(quizEvent.metadata.project_category),
              audienceType: asString(quizEvent.metadata.audience_type),
            }
          : null,
      };
    })
    .filter(Boolean) as AdminLead[];

  const classificationFilteredLeads = leads.filter((lead) => {
    if (searchParams.clientType && lead.client.clientType !== searchParams.clientType) {
      return false;
    }

    if (
      searchParams.relationshipStatus &&
      lead.client.relationshipStatus !== searchParams.relationshipStatus
    ) {
      return false;
    }

    return true;
  });
  const query = searchParams.q?.trim().toLowerCase();

  if (!query) {
    return classificationFilteredLeads;
  }

  return classificationFilteredLeads.filter((lead) => {
    const haystack = [
      lead.publicId,
      lead.client.name,
      lead.client.company,
      lead.client.clientType,
      clientTypeSearchLabels[lead.client.clientType ?? ""],
      lead.client.clientTypeOther,
      lead.client.relationshipStatus,
      relationshipStatusSearchLabels[lead.client.relationshipStatus],
      lead.client.relationshipStatusOther,
      lead.productInterest,
      lead.productInterestOther,
      lead.projectTitle,
      lead.projectType,
      lead.location,
      ...lead.contacts.map((contact) => contact.value),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  });
}

export async function getUnresolvedLeelooWorkQueue(): Promise<AdminUnresolvedLeelooItem[]> {
  const webhookRows = await selectRows(
    "integration_webhook_events",
    new URLSearchParams({
      select: "id,client_id,payload,created_at",
      provider: "eq.leeloo",
      status: "eq.processed",
      lead_id: "is.null",
      order: "created_at.asc",
      limit: "500",
    }),
  );
  const unresolvedRows = webhookRows
    .map((row) => {
      const payload = asRecord(row.payload);
      const data = asRecord(payload?.data);
      const resolution = asRecord(payload?.resolution);
      const id = asString(row.id);
      const clientId = asString(row.client_id);
      const eventType = asString(payload?.type)?.toUpperCase();
      const reason = asString(resolution?.reason);
      const receiptCreatedAt = asString(row.created_at);

      if (
        !id ||
        !clientId ||
        !receiptCreatedAt ||
        asString(resolution?.status) !== "needs_manual_link" ||
        (eventType !== "INCOME_MESSAGE" && eventType !== "SUBSCRIBE") ||
        (reason !== "lead_not_found" && reason !== "multiple_open_leads")
      ) {
        return null;
      }

      const accountId = asString(data?.account_id);
      const personId = asString(data?.person_id);

      return {
        id,
        clientId,
        eventType,
        text: asString(data?.text),
        createdAt: asString(data?.created_at) ?? receiptCreatedAt,
        reason,
        requestedLeadPublicId: asString(resolution?.requested_lead_public_id),
        chatUrl: accountId && personId ? buildLeelooChatUrl({ accountId, personId }) : null,
      };
    })
    .filter(Boolean) as Array<{
      id: string;
      clientId: string;
      eventType: "INCOME_MESSAGE" | "SUBSCRIBE";
      text: string | null;
      createdAt: string;
      reason: "lead_not_found" | "multiple_open_leads";
      requestedLeadPublicId: string | null;
      chatUrl: string | null;
    }>;

  if (!unresolvedRows.length) {
    return [];
  }

  const clientIds = Array.from(new Set(unresolvedRows.map((row) => row.clientId)));
  const [clientRows, clientLeads] = await Promise.all([
    selectRows(
      "clients",
      new URLSearchParams({
        select: "id,public_id,name,company",
        id: inFilter(clientIds),
      }),
    ),
    getAdminLeads({ archive: "active" }),
  ]);
  const clientsById = new Map(
    clientRows
      .map((row) => {
        const id = asString(row.id);

        return id
          ? ([
              id,
              {
                id,
                publicId: asString(row.public_id),
                name: asString(row.name),
                company: asString(row.company),
              },
            ] as const)
          : null;
      })
      .filter(Boolean) as Array<
      readonly [
        string,
        { id: string; publicId: string | null; name: string | null; company: string | null },
      ]
    >,
  );
  const openStatuses = new Set(["new", "in_progress", "qualified", "proposal_sent"]);

  return unresolvedRows.map((row) => ({
    id: row.id,
    eventType: row.eventType,
    text: row.text,
    createdAt: row.createdAt,
    reason: row.reason,
    requestedLeadPublicId: row.requestedLeadPublicId,
    chatUrl: row.chatUrl,
    client: clientsById.get(row.clientId) ?? {
      id: row.clientId,
      publicId: null,
      name: null,
      company: null,
    },
    candidateLeads: clientLeads
      .filter((lead) => lead.client.id === row.clientId)
      .sort(
        (a, b) =>
          Number(openStatuses.has(b.status)) - Number(openStatuses.has(a.status)) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
  }));
}

export async function getAdminLeadDetails(publicId: string) {
  const leadRows = await selectRows(
    "leads",
    new URLSearchParams({
      select:
        "id,public_id,client_id,source_page,source_cta,initial_channel,product_interest,product_interest_other,project_title,project_type,scale,location,timeline,status,priority,proposal_amount,proposal_currency,special_terms_value,special_terms_unit,won_amount,won_currency,archived_at,archived_by,archive_reason,archive_note,created_at,updated_at,assigned_to,clients(id,public_id,name,company,client_type,client_type_other,relationship_status,relationship_status_other)",
      public_id: `eq.${publicId}`,
      limit: "1",
    }),
  );
  const leadRow = leadRows[0];
  const id = asString(leadRow?.id);
  const clientId = asString(leadRow?.client_id);
  const createdAt = asString(leadRow?.created_at);
  const updatedAt = asString(leadRow?.updated_at);
  const status = asString(leadRow?.status);
  const priority = asString(leadRow?.priority);

  if (!leadRow || !id || !clientId || !createdAt || !updatedAt || !status || !priority) {
    return null;
  }

  const [
    contactRows,
    eventRows,
    messageRows,
    fileRows,
    leelooRows,
    shareRows,
    deliveryRows,
    deliveryEvents,
    bundleRows,
    transferRows,
    letterRows,
  ] = await Promise.all([
    selectRows(
      "client_contacts",
      new URLSearchParams({
        select: "id,client_id,contact_type,contact_value,label,is_primary,created_at",
        client_id: `eq.${clientId}`,
        order: "is_primary.desc,created_at.desc",
      }),
    ),
    selectRows(
      "lead_events",
      new URLSearchParams({
        select:
          "id,lead_id,event_type,channel,source_page,source_cta,metadata,created_at",
        lead_id: `eq.${id}`,
        order: "created_at.desc",
        limit: "200",
      }),
    ),
    selectRows(
      "leeloo_chat_messages",
      new URLSearchParams({
        select:
          "id,account_id,external_message_id,direction,message_type,text,is_read,message_created_at,raw_payload",
        client_id: `eq.${clientId}`,
        order: "message_created_at.desc",
        limit: "500",
      }),
    ),
    selectRows(
      "lead_files",
      new URLSearchParams({
        select:
          "id,file_name,file_type,file_size,storage_bucket,storage_path,file_category,source,uploaded_by,created_at",
        client_id: `eq.${clientId}`,
        or: `(lead_id.eq.${id},lead_id.is.null)`,
        order: "created_at.desc",
      }),
    ),
    selectRows(
      "leeloo_communication_channels",
      new URLSearchParams({
        select:
          "account_id,person_id,channel_type,display_name,last_synced_at,last_seen_at,is_primary,updated_at",
        client_id: `eq.${clientId}`,
        order: "is_primary.desc,updated_at.desc",
      }),
    ),
    selectRows(
      "lead_file_shares",
      new URLSearchParams({
        select:
          "id,file_id,token,expires_at,revoked_at,open_count,last_opened_at,created_by,created_at",
        lead_id: `eq.${id}`,
        order: "created_at.desc",
      }),
    ),
    selectRows(
      "lead_file_deliveries",
      new URLSearchParams({
        select:
          "id,share_id,account_id,status,message_text,attempt_count,last_error,sent_at,created_at",
        lead_id: `eq.${id}`,
        order: "created_at.desc",
      }),
    ),
    selectRows(
      "lead_events",
      new URLSearchParams({
        select: "id,event_type,metadata,created_at",
        lead_id: `eq.${id}`,
        event_type: "in.(file_sent_via_leeloo,file_delivery_failed)",
        order: "created_at.desc",
      }),
    ),
    selectRows("lead_events",new URLSearchParams({
      select:"id,lead_id,event_type,channel,source_page,source_cta,metadata,created_at",
      lead_id:"eq."+id, client_id:"eq."+clientId,
      event_type:"in.(document_bundle,document_bundle_revoked)",
      order:"created_at.desc",
    })),
    selectRows("lead_events",new URLSearchParams({
      select:"id,event_type,metadata,created_at",lead_id:"eq."+id,client_id:"eq."+clientId,
      event_type:"eq.bundle_file_served",order:"created_at.desc",
    })),
    // Keep outgoing correspondence available even after it leaves the activity feed.
    selectRows("lead_events",new URLSearchParams({
      select:"id,event_type,metadata,created_at",lead_id:"eq."+id,
      event_type:"eq.business_letter_sent",order:"created_at.desc",
    })),
  ]);

  const client = asRecord(leadRow.clients);
  const contacts = contactRows.map(normalizeContact).filter(Boolean) as AdminContact[];
  const events = eventRows.map(normalizeFullEvent).filter(Boolean) as AdminLeadEvent[];
  const normalizedChatMessages = messageRows
    .map(normalizeChatMessage)
    .filter(Boolean) as AdminChatMessage[];
  const multiChannel = process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1";
  const channelMap = new Map(leelooRows.map(row => [asString(row.account_id), row]));
  const chatMessages = normalizedChatMessages.map((message) => {
    const channel = multiChannel ? channelMap.get(message.accountId) : leelooRows[0];
    const lastSeenAt = asString(channel?.last_seen_at);
    return {
      ...message,
      channelType: multiChannel ? asString(channel?.channel_type) : null,
      isUnread: message.direction === "incoming" &&
        (!lastSeenAt || new Date(message.createdAt).getTime() > new Date(lastSeenAt).getTime()),
    };
  });
  const unreadMessageCount = chatMessages.filter(
    (message) => message.isUnread,
  ).length;
  const lastMessageAt = chatMessages[0]?.createdAt ?? null;
  const files = fileRows.map(normalizeFile).filter(Boolean) as AdminLeadFile[];
  const latestShareByFile = new Map<string, SupabaseRow>();

  for (const shareRow of shareRows) {
    const fileId = asString(shareRow.file_id);

    if (fileId && !latestShareByFile.has(fileId)) {
      latestShareByFile.set(fileId, shareRow);
    }
  }

  const conflicts = primaryConflicts(contacts);
  const recipients = (await documentRecipients(leelooRows))
    .filter(r => !r.email || visibleEmail(r.address, contacts)).map(r=>{
    const type = r.email ? "email" : r.channelType.toLowerCase();
    const contact = r.address && contacts.find(c=>contactKey(c.type,c.value)===contactKey(type,r.address!));
    if(!contact) return r;
    const title = contactTitle(contact.label);
    const primary = contact.isPrimary && !conflicts.has(type);
    const label = [r.label, title && !r.label.includes(title) ? title : "",primary?"основний":""].filter(Boolean).join(" · ");
    return {...r,label,key:createHash("sha256").update(JSON.stringify([r.key,label])).digest("hex")};
  });
  // One delivery row per share serializes attempts. Events preserve each recipient's result.
  const byShare = new Map<string, Map<string, AdminFileDelivery>>();
  function remember(row: SupabaseRow) {
    const shareId = asString(row.share_id);
    const accountId = asString(row.account_id);
    if (!shareId || !accountId) return;
    const history = byShare.get(shareId) ?? new Map<string, AdminFileDelivery>();
    const key = accountId + (row.text_only === true ? ":text" : ":document");
    if (history.has(key)) return;
    const recipient = asString(row.recipient) ?? recipients.find(item => item.accountId === accountId)?.label;
    const delivery = normalizeAdminFileDelivery({ ...row, recipient });
    if (delivery) history.set(key, delivery);
    byShare.set(shareId, history);
  }
  for (const row of deliveryRows) {
    const last = deliveryEvents.map(event => asRecord(event.metadata)).find(meta =>
      meta?.share_id === row.share_id && meta?.account_id === row.account_id);
    remember({ ...row, recipient: last?.recipient, text_only: row.status === "queued"
      ? !/\/(?:d|documents)\/[\w-]{16,}/.test(asString(row.message_text) ?? "") : last?.text_only });
  }
  for (const event of deliveryEvents) {
    const meta = asRecord(event.metadata);
    const sent = event.event_type === "file_sent_via_leeloo";
    remember({
      ...meta, id: event.id, created_at: event.created_at,
      sent_at: sent ? event.created_at : null, status: sent ? "sent" : "failed",
      message_text: meta?.message_text ?? "Текст попередньої спроби не збережено",
    });
    const previous = asRecord(meta?.previous_delivery);
    if (previous) remember(previous);
  }

  const filesWithUrls = await Promise.all(
    files.map(async (file) => ({
      ...file,
      signedUrl: await createSignedStorageUrl(file.storageBucket, file.storagePath),
      share: (() => {
        const shareRow = latestShareByFile.get(file.id);
        const shareId = asString(shareRow?.id);
        return normalizeAdminFileShare(
          shareRow,
          Array.from(byShare.get(shareId ?? "")?.values() ?? []),
        );
      })(),
    })),
  );
  const latestEvent = events[0] ?? null;
  const quizEvent = events.find((event) => event.type === "quiz_submitted") ?? null;
  const leelooRow = contactSchemaReady()
    ? leelooRows.find(row => recipients.some(r => r.accountId === row.account_id))
    : leelooRows[0];
  const leelooAccountId = asString(leelooRow?.account_id);
  const leelooPersonId = asString(leelooRow?.person_id);
  const leelooChat =
    leelooRow && leelooAccountId && leelooPersonId
      ? {
          url: buildLeelooChatUrl({
            accountId: leelooAccountId,
            personId: leelooPersonId,
          }),
          accountId: leelooAccountId,
          personId: leelooPersonId,
          displayName: asString(leelooRow.display_name),
          channelType: asString(leelooRow.channel_type),
          lastSyncedAt: asString(leelooRow.last_synced_at),
        }
      : null;
  return {
    id,
    publicId,
    createdAt,
    updatedAt,
    ownerId: asString(leadRow.assigned_to),
    archivedAt: asString(leadRow.archived_at),
    archivedBy: asString(leadRow.archived_by),
    archiveReason: asString(leadRow.archive_reason),
    archiveNote: asString(leadRow.archive_note),
    isArchived: Boolean(asString(leadRow.archived_at)),
    status,
    priority,
    sourcePage: asString(leadRow.source_page),
    sourceCta: asString(leadRow.source_cta),
    initialChannel: asString(leadRow.initial_channel) ?? "site",
    productInterest: asString(leadRow.product_interest),
    productInterestOther: asString(leadRow.product_interest_other),
    projectTitle: asString(leadRow.project_title),
    projectType: asString(leadRow.project_type),
    scale: asString(leadRow.scale),
    location: asString(leadRow.location),
    timeline: asString(leadRow.timeline),
    proposalAmount: asMoneyAmount(leadRow.proposal_amount),
    proposalCurrency: asString(leadRow.proposal_currency),
    specialTermsValue: asMoneyAmount(leadRow.special_terms_value),
    specialTermsUnit: asString(leadRow.special_terms_unit),
    wonAmount: asMoneyAmount(leadRow.won_amount),
    wonCurrency: asString(leadRow.won_currency),
    client: {
      id: clientId,
      publicId: asString(client?.public_id),
      name: asString(client?.name),
      company: asString(client?.company),
      clientType: asString(client?.client_type),
      clientTypeOther: asString(client?.client_type_other),
      relationshipStatus: asString(client?.relationship_status) ?? "regular",
      relationshipStatusOther: asString(client?.relationship_status_other),
    },
    contacts,
    latestEvent: latestEvent
      ? {
          type: latestEvent.type,
          createdAt: latestEvent.createdAt,
          text: asString(latestEvent.metadata.text),
        }
      : null,
    quiz: quizEvent
      ? {
          projectTitle: asString(quizEvent.metadata.project_title),
          projectSlug: asString(quizEvent.metadata.project_slug),
          projectCategory: asString(quizEvent.metadata.project_category),
          audienceType: asString(quizEvent.metadata.audience_type),
        }
      : null,
    events,
    sentEmails: [...letterRows, ...deliveryEvents.filter(row =>
      row.event_type === "file_sent_via_leeloo" && asString(asRecord(row.metadata)?.address))]
      .map(normalizeFullEvent)
      .filter((event): event is AdminLeadEvent => event !== null)
      .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)),
    fileProtection: protectedFiles(shareRows,bundleRows),
    bundles: bundleRows.map(normalizeFullEvent).filter(Boolean) as AdminLeadEvent[],
    bundleTransfers: transferRows.map(normalizeFullEvent).filter(Boolean) as AdminLeadEvent[],
    chatMessages,
    unreadMessageCount,
    unresolvedMessageCount: 0,
    lastMessageAt,
    files: filesWithUrls,
    leelooChat,
    recipients,
    unresolvedLeelooMessages: [],
  } satisfies AdminLeadDetails;
}

export async function assignUnresolvedLeelooMessage({
  publicId,
  webhookEventId,
  actorName,
}: {
  publicId: string;
  webhookEventId: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const eventId = cleanString(webhookEventId, 100);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!eventId) {
    throw new Error("Webhook event id is required");
  }

  const rows = await selectRows(
    "integration_webhook_events",
    new URLSearchParams({
      select: "id,client_id,lead_id,payload,status",
      id: `eq.${eventId}`,
      limit: "1",
    }),
  );
  const row = rows[0];
  const existingLeadId = asString(row?.lead_id);
  const payload = asRecord(row?.payload);
  const data = asRecord(payload?.data);
  const resolution = asRecord(payload?.resolution);
  const eventType = asString(payload?.type)?.toUpperCase();

  if (!row || asString(row.client_id) !== lead.client.id) {
    throw new Error("Unresolved message does not belong to this client");
  }

  if (existingLeadId) {
    if (existingLeadId === lead.id) {
      return { linked: true, duplicate: true } as const;
    }

    throw new Error("Unresolved message is already linked to another lead");
  }

  if (
    asString(resolution?.status) !== "needs_manual_link" ||
    (eventType !== "INCOME_MESSAGE" && eventType !== "SUBSCRIBE")
  ) {
    throw new Error("Webhook event does not require manual linking");
  }

  const existingLeadEvents = await selectRows(
    "lead_events",
    new URLSearchParams({
      select: "id",
      lead_id: `eq.${lead.id}`,
      "metadata->>webhook_event_id": `eq.${eventId}`,
      limit: "1",
    }),
  );

  if (!existingLeadEvents.length) {
    await insertRows("lead_events", {
      client_id: lead.client.id,
      lead_id: lead.id,
      event_type: eventType === "SUBSCRIBE" ? "leeloo_subscribed" : "message_received",
      channel: "telegram",
      metadata: {
        provider: "leeloo",
        webhook_event_id: eventId,
        leeloo_event_type: eventType,
        leeloo_account_id: asString(data?.account_id),
        leeloo_person_id: asString(data?.person_id),
        text: asString(data?.text),
        webhook_created_at: asString(data?.created_at),
        manual_link_actor: cleanActorName(actorName),
        manual_linked_at: new Date().toISOString(),
      },
    });
  }

  await updateRows("integration_webhook_events", { id: eventId }, {
    lead_id: lead.id,
    payload: {
      ...payload,
      resolution: {
        ...resolution,
        status: "linked",
        linked_lead_public_id: lead.publicId,
        linked_at: new Date().toISOString(),
        linked_by: cleanActorName(actorName),
      },
    },
  });

  const accountId = asString(data?.account_id);
  const personId = asString(data?.person_id);

  if (eventType === "INCOME_MESSAGE" && accountId && personId) {
    try {
      await syncLeelooChatHistory({
        clientId: lead.client.id,
        accountId,
        personId,
      });
    } catch (error) {
      console.error("Leeloo chat history sync after manual linking failed", error);
    }
  }

  return { linked: true, duplicate: false } as const;
}

export async function linkAdminLeadToLeelooChat({
  publicId,
  chatUrl,
  actorName,
}: {
  publicId: string;
  chatUrl: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const cleanChatUrl = cleanString(chatUrl, 500);

  if (!lead) {
    throw new Error("Lead not found");
  }

  let linkedLead: AdminLeadDetails = lead;

  if (!cleanChatUrl) {
    throw new Error("Leeloo chat URL is required");
  }

  const { accountId, personId } = parseLeelooChatUrl(cleanChatUrl);
  const person = await getLeelooPersonByAccountId(accountId);

  if (person.id && person.id !== personId) {
    throw new Error("Leeloo chat URL does not match the account owner");
  }

  const existingRows = await selectRows(
    "leeloo_communication_channels",
    new URLSearchParams({
      select: "id,client_id",
      account_id: `eq.${accountId}`,
      limit: "1",
    }),
  );
  const existingId = asString(existingRows[0]?.id);
  const existingClientId = asString(existingRows[0]?.client_id);

  if (existingClientId && existingClientId !== linkedLead.client.id) {
    linkedLead = await reassignAdminLeadToClient({
      lead: linkedLead,
      clientId: existingClientId,
      accountId,
      personId: person.id ?? personId,
      actorName,
    });
  }

  const account = person.accounts?.find((item) => item.account_id === accountId);
  const payload = {
    client_id: linkedLead.client.id,
    person_id: person.id ?? personId,
    communication_channel_id: account?.connection_id ?? accountId,
    channel_type: account?.from?.toLowerCase() ?? null,
    display_name: person.name ?? linkedLead.client.name ?? linkedLead.client.company,
    is_primary: true,
    last_synced_at: new Date().toISOString(),
  };

  if (existingId) {
    await updateRows("leeloo_communication_channels", { id: existingId }, payload);
  } else {
    await insertRows("leeloo_communication_channels", {
      account_id: accountId,
      ...payload,
    });
  }

  await insertAdminEvent({
    lead: linkedLead,
    eventType: "leeloo_chat_linked",
    metadata: {
      leeloo_account_id: accountId,
      leeloo_person_id: person.id ?? personId,
      actor: cleanActorName(actorName),
    },
  });

  await syncAdminLeadDealToLeeloo(linkedLead.publicId);

  return { linked: true };
}

const allowedLeadStatuses = new Set([
  "new",
  "in_progress",
  "qualified",
  "proposal_sent",
  "won",
  "lost",
  "no_response",
  "spam",
]);

export const archiveReasonLabels = {
  lost: "Втрачена",
  spam: "Спам",
  duplicate: "Дубль",
  test: "Тестова заявка",
  non_target: "Нецільова заявка",
  wrong_contact: "Помилковий контакт",
  completed: "Завершена угода",
  temporary: "Тимчасово прибрано",
} as const;

export type ArchiveReason = keyof typeof archiveReasonLabels;

const allowedArchiveReasons = new Set<ArchiveReason>(
  Object.keys(archiveReasonLabels) as ArchiveReason[],
);

const archiveReasonStatuses: Partial<Record<ArchiveReason, string>> = {
  lost: "lost",
  spam: "spam",
  duplicate: "lost",
  test: "lost",
  non_target: "lost",
  wrong_contact: "lost",
};

const allowedPriorities = new Set(["hot", "warm", "cold"]);

const allowedClientTypes = new Set([
  "developer",
  "builder",
  "general_contractor",
  "community",
  "architect",
  "private_client",
  "business",
  "other",
  "unknown",
]);

const allowedRelationshipStatuses = new Set([
  "regular",
  "returning",
  "partner",
  "dealer",
  "vip",
  "other",
]);

const clientTypeSearchLabels: Record<string, string> = {
  developer: "девелопер",
  builder: "забудовник",
  general_contractor: "генпідрядник генеральний підрядник",
  community: "громада",
  architect: "архітектор",
  private_client: "приватний клієнт",
  business: "бізнес",
  other: "інше",
  unknown: "не визначено",
};

const relationshipStatusSearchLabels: Record<string, string> = {
  regular: "звичайний",
  returning: "постійний постійний клієнт",
  partner: "партнер",
  dealer: "дилер",
  vip: "vip",
  other: "інше",
};

const allowedManualSourceKinds = new Set([
  "call",
  "meeting",
  "conference",
  "referral",
  "personal",
  "old_client",
  "other",
]);

const allowedContactTypes = new Set(["phone", "email", "telegram", "viber", "whatsapp"]);

async function insertAdminEvent({
  lead,
  eventType,
  metadata,
}: {
  lead: AdminLeadDetails;
  eventType: string;
  metadata: SupabaseRow;
}) {
  await insertRows("lead_events", {
    client_id: lead.client.id,
    lead_id: lead.id,
    event_type: eventType,
    channel: "admin",
    source_cta: "admin_panel",
    metadata,
  });
}

const leadScopedClientTables = [
  "lead_events",
  "leeloo_chat_messages",
  "lead_files",
  "lead_file_shares",
  "lead_file_deliveries",
  "integration_webhook_events",
] as const;

async function reassignAdminLeadToClient({
  lead,
  clientId,
  accountId,
  personId,
  actorName,
}: {
  lead: AdminLeadDetails;
  clientId: string;
  accountId: string;
  personId: string;
  actorName?: unknown;
}) {
  if (lead.client.id === clientId) {
    return lead;
  }

  const previousClientId = lead.client.id;

  for (const table of leadScopedClientTables) {
    await updateRows(table, { lead_id: lead.id }, { client_id: clientId });
  }

  await updateRows("leads", { id: lead.id }, { client_id: clientId });

  await insertRows("lead_events", {
    client_id: clientId,
    lead_id: lead.id,
    event_type: "lead_client_reassigned",
    channel: "admin",
    source_cta: "admin_panel",
    metadata: {
      previous_client_id: previousClientId,
      next_client_id: clientId,
      leeloo_account_id: accountId,
      leeloo_person_id: personId,
      reason: "existing_leeloo_chat",
      actor: cleanActorName(actorName),
    },
  });

  const updatedLead = await getAdminLeadDetails(lead.publicId);

  if (!updatedLead) {
    throw new Error("Lead not found after client reassignment");
  }

  return updatedLead;
}

async function syncAdminLeadDealToLeeloo(publicId: string) {
  if (!isLeelooConfigured()) {
    return { synced: false, reason: "not_configured" } as const;
  }

  const lead = await getAdminLeadDetails(publicId);

  if (!lead?.leelooChat?.personId) {
    return { synced: false, reason: "chat_not_linked" } as const;
  }

  try {
    const result = await syncLeelooDeal({
      publicId: lead.publicId,
      personId: lead.leelooChat.personId,
      productInterest: lead.productInterest,
      status: lead.status,
      proposalAmount: lead.proposalAmount,
      proposalCurrency: lead.proposalCurrency,
      wonAmount: lead.wonAmount,
      wonCurrency: lead.wonCurrency,
    });

    await insertAdminEvent({
      lead,
      eventType: "leeloo_deal_synced",
      metadata: {
        action: result.action,
        deal_id: result.dealId,
        sales_plan_id: result.salesPlanId,
        sales_plan_name: result.salesPlanName,
        status_id: result.statusId,
        status_name: result.statusName,
        value: result.value,
        currency: result.currency,
        moved_from: result.movedFrom ?? null,
        direction: "crm_to_leeloo",
      },
    });

    try {
      await recordCrmDealSync({
        leadId: lead.id,
        clientId: lead.client.id,
        personId: lead.leelooChat.personId,
        result,
      });
      await syncLeelooClientContext({
        clientId: lead.client.id,
        personId: lead.leelooChat.personId,
      });
    } catch (contextError) {
      const contextErrorMessage = contextError instanceof Error
        ? contextError.message.slice(0, 1000)
        : "Unknown error";

      console.error("Leeloo deal link or client context sync failed", contextError);
      await insertAdminEvent({
        lead,
        eventType: "leeloo_context_sync_failed",
        metadata: {
          error: contextErrorMessage,
          direction: "crm_to_leeloo",
          deal_id: result.dealId,
        },
      });
    }

    return { synced: true, result } as const;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message.slice(0, 1000) : "Unknown error";

    try {
      await insertAdminEvent({
        lead,
        eventType: "leeloo_deal_sync_failed",
        metadata: {
          error: errorMessage,
          direction: "crm_to_leeloo",
        },
      });
    } catch (eventError) {
      console.error("Failed to record Leeloo deal sync error", eventError);
    }

    console.error("Leeloo deal sync failed", error);
    return { synced: false, reason: "sync_failed", error: errorMessage } as const;
  }
}

export async function syncAdminLeadToLeeloo(publicId: string) {
  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!lead.leelooChat) {
    throw new Error("Leeloo chat is not linked");
  }

  const result = await syncAdminLeadDealToLeeloo(publicId);

  if (!result.synced) {
    throw new Error(
      result.reason === "not_configured"
        ? "Leeloo is not configured"
        : "Leeloo deal sync failed",
    );
  }

  return result.result;
}

async function transitionAdminLeadStatus({
  lead,
  nextStatus,
  allowedCurrentStatuses,
  actorName,
  reason,
}: {
  lead: AdminLeadDetails;
  nextStatus: string;
  allowedCurrentStatuses: ReadonlySet<string>;
  actorName?: unknown;
  reason: string;
}) {
  if (lead.status === nextStatus || !allowedCurrentStatuses.has(lead.status)) {
    return { updated: false };
  }

  const updatedRows = await updateRows(
    "leads",
    { id: lead.id, status: lead.status },
    { status: nextStatus },
  );

  if (!updatedRows.length) {
    return { updated: false };
  }

  await insertAdminEvent({
    lead,
    eventType: "lead_updated",
    metadata: {
      changed_fields: ["status"],
      before: { status: lead.status },
      after: { status: nextStatus },
      actor: cleanActorName(actorName),
      automatic: true,
      reason,
    },
  });

  await syncAdminLeadDealToLeeloo(lead.publicId);

  return { updated: true };
}

export async function openAdminLeadLeelooChat(publicId: string, recipientKey?: string) {
  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!lead.leelooChat) {
    throw new Error("Leeloo chat is not linked");
  }

  const multi = process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1";
  if (multi && lead.recipients.length > 1 && !recipientKey) {
    throw new Error("Choose a chat recipient");
  }
  const target = recipientKey && multi
    ? lead.recipients.find(r => r.key === recipientKey)
    : lead.leelooChat;
  if (!target) throw new Error("Chat recipient changed");
  await updateRows(
    "leeloo_communication_channels",
    { account_id: target.accountId, client_id: lead.client.id },
    { last_seen_at: new Date().toISOString() },
  );

  return { chatUrl: buildLeelooChatUrl(target) };
}

function changedFields(before: SupabaseRow, after: SupabaseRow) {
  return Object.keys(after).filter((key) => before[key] !== after[key]);
}

export async function updateAdminLeadWorkingFields({
  publicId,
  productInterest,
  productInterestOther,
  projectTitle,
  projectType,
  projectTypeOther,
  scale,
  location,
  timeline,
  status,
  priority,
  proposalAmount,
  proposalCurrency,
  specialTermsValue,
  specialTermsUnit,
  wonAmount,
  wonCurrency,
  note,
  actorName,
}: {
  publicId: string;
  productInterest: unknown;
  productInterestOther: unknown;
  projectTitle: unknown;
  projectType: unknown;
  projectTypeOther: unknown;
  scale: unknown;
  location: unknown;
  timeline: unknown;
  status: unknown;
  priority: unknown;
  proposalAmount?: unknown;
  proposalCurrency?: unknown;
  specialTermsValue?: unknown;
  specialTermsUnit?: unknown;
  wonAmount?: unknown;
  wonCurrency?: unknown;
  note?: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    throw new Error("Lead not found");
  }

  const nextStatus = cleanString(status, 80);
  const nextPriority = cleanString(priority, 40);
  const nextProposalAmount = cleanMoneyAmount(proposalAmount);
  const nextProposalCurrency = nextProposalAmount === null ? null : cleanCurrency(proposalCurrency) ?? "UAH";
  const nextSpecialTermsValue = cleanMoneyAmount(specialTermsValue);
  const nextSpecialTermsUnit = nextSpecialTermsValue === null
    ? null
    : normalizeSpecialTermsUnit(specialTermsUnit) ?? "percent";
  const nextWonAmount = cleanMoneyAmount(wonAmount);
  const nextWonCurrency = nextWonAmount === null ? null : cleanCurrency(wonCurrency) ?? "UAH";
  const nextProductInterest = canonicalizeProductDirection(cleanString(productInterest, 220));
  const nextProjectTitle = cleanString(projectTitle, 220);

  if (!nextProductInterest) {
    throw new Error("Product interest is required");
  }

  const nextProductInterestOther = cleanRequiredOtherDetail(
    productInterestOther,
    nextProductInterest === "Інше",
    "Product interest",
  );
  const nextProjectType = cleanString(projectType, 220);
  const nextProjectTypeOther = cleanRequiredOtherDetail(
    projectTypeOther,
    nextProjectType === "Інше",
    "Product model",
  );
  const resolvedProjectType = nextProjectType === "Інше"
    ? `Інше: ${nextProjectTypeOther}`
    : nextProjectType;

  if (nextSpecialTermsUnit === "percent" && nextSpecialTermsValue !== null && nextSpecialTermsValue > 100) {
    throw new Error("Percent special terms cannot exceed 100");
  }

  if (!nextStatus || !allowedLeadStatuses.has(nextStatus)) {
    throw new Error("Invalid lead status");
  }

  if (!nextPriority || !allowedPriorities.has(nextPriority)) {
    throw new Error("Invalid lead priority");
  }

  const before = {
    product_interest: lead.productInterest,
    product_interest_other: lead.productInterestOther,
    project_title: lead.projectTitle,
    project_type: lead.projectType,
    scale: lead.scale,
    location: lead.location,
    timeline: lead.timeline,
    status: lead.status,
    priority: lead.priority,
    proposal_amount: lead.proposalAmount,
    proposal_currency: lead.proposalCurrency,
    special_terms_value: lead.specialTermsValue,
    special_terms_unit: lead.specialTermsUnit,
    won_amount: lead.wonAmount,
    won_currency: lead.wonCurrency,
  };
  const after = {
    product_interest: nextProductInterest,
    product_interest_other: nextProductInterestOther,
    project_title: nextProjectTitle,
    project_type: resolvedProjectType,
    scale: cleanString(scale, 220),
    location: cleanString(location, 220),
    timeline: cleanString(timeline, 220),
    status: nextStatus,
    priority: nextPriority,
    proposal_amount: nextProposalAmount,
    proposal_currency: nextProposalCurrency,
    special_terms_value: nextSpecialTermsValue,
    special_terms_unit: nextSpecialTermsUnit,
    won_amount: nextWonAmount,
    won_currency: nextWonCurrency,
  };
  return saveWorkingFields(lead, before, after, note, actorName);
}

async function saveWorkingFields(lead: AdminLeadDetails, before: SupabaseRow, after: SupabaseRow,
  note: unknown, actorName: unknown, version?: string) {
  const fields = changedFields(before, after);
  const managerNote = cleanString(note, 1200);

  if (!fields.length && !managerNote) {
    return { updated: false };
  }

  if (fields.length) {
    const rows = await updateRows("leads", version ? { id: lead.id, updated_at: version } : { id: lead.id },
      Object.fromEntries(fields.map(key => [key, after[key]])));
    if (version && rows.length !== 1) throw Error("Stale card");
  }

  await insertAdminEvent({
    lead,
    eventType: "lead_updated",
    metadata: {
      changed_fields: fields,
      before,
      after,
      note: managerNote,
      actor: cleanActorName(actorName),
    },
  });

  const leelooRelevantFields = new Set([
    "product_interest",
    "product_interest_other",
    "project_title",
    "status",
    "proposal_amount",
    "proposal_currency",
    "won_amount",
    "won_currency",
  ]);

  if (fields.some((field) => leelooRelevantFields.has(field))) {
    return { updated: true, leelooSync: await syncAdminLeadDealToLeeloo(lead.publicId) };
  }

  return { updated: true };
}

async function saveStage(lead:AdminLeadDetails,before:SupabaseRow,after:SupabaseRow,actor:string,form:FormData){
  if(process.env.TIMBERX_CRM_SIMPLE_LIST!=="1" || before.status===after.status || !["won","lost"].includes(String(after.status)))
    return saveWorkingFields(lead,before,after,null,actor,lead.updatedAt);
  const won=after.status==="won";
  const reason=won?null:cleanString(form.get("lossReason"),1200);
  if(won){
    const amount=cleanMoneyAmount(form.get("closeAmount")), currency=cleanCurrency(form.get("closeCurrency"));
    if(!amount||!currency)throw Error("Invalid close amount");
    after={...after,won_amount:amount,won_currency:currency};
  }else if(!reason)throw Error("Missing loss reason");
  const patch=Object.fromEntries(changedFields(before,after).map(k=>[k,after[k]]));
  const result=await listMutation(lead.publicId,actor,{op:"close",version:lead.updatedAt,client:lead.client.id,
    patch,reason,...(form.has("finishAll")?{finish:form.getAll("taskVersion")}:{})});
  if(!result.updated)throw Error("Missing confirmation");
  return {updated:true,leelooSync:await syncAdminLeadDealToLeeloo(lead.publicId)};
}

export async function saveListField(lead: AdminLeadDetails, actor: string, change: {status:string}|{owner:string|null}|{priority:string},form:FormData) {
  if ("priority" in change) {
    if (!allowedPriorities.has(change.priority)) throw Error("Invalid priority");
    return saveWorkingFields(lead,{priority:lead.priority},change,null,actor,lead.updatedAt);
  }
  if ("status" in change) {
    if (!allowedLeadStatuses.has(change.status)) throw Error("Invalid status");
    return saveStage(lead, {status:lead.status}, change, actor, form);
  }
  const after: SupabaseRow = {assigned_to:change.owner};
  if (lead.ownerId !== change.owner) after.assigned_at = change.owner ? new Date().toISOString() : null;
  return saveWorkingFields(lead, {assigned_to:lead.ownerId}, after, null, actor, lead.updatedAt);
}

// Each dialog writes only its own fields, using the version displayed when it opened.
export async function saveCardSection(lead: AdminLeadDetails, section: "project" | "finance",
  form: FormData, actor: string, owner: string | null) {
  const value = (key: string) => {
    const raw = form.get(key);
    if (typeof raw !== "string") throw Error("Incomplete card");
    return raw.trim();
  };
  if (section === "finance") {
    const proposal = cleanMoneyAmount(value("proposalAmount"));
    const won = cleanMoneyAmount(value("wonAmount"));
    const terms = cleanMoneyAmount(value("specialTermsValue"));
    const unit = normalizeSpecialTermsUnit(value("specialTermsUnit"));
    const currency = cleanCurrency(value("proposalCurrency"));
    const wonCurrency = cleanCurrency(value("wonCurrency"));
    if (!currency || !wonCurrency || !unit || (unit === "percent" && (terms ?? 0) > 100)) throw Error("Invalid finance");
    return saveWorkingFields(lead, {
      proposal_amount: lead.proposalAmount, proposal_currency: lead.proposalCurrency,
      won_amount: lead.wonAmount, won_currency: lead.wonCurrency,
      special_terms_value: lead.specialTermsValue, special_terms_unit: lead.specialTermsUnit,
    }, {
      proposal_amount: proposal, proposal_currency: proposal === null ? null : currency,
      won_amount: won, won_currency: won === null ? null : wonCurrency,
      special_terms_value: terms, special_terms_unit: terms === null ? null : unit,
    }, null, actor, lead.updatedAt);
  }
  const status = value("status"), priority = value("priority");
  if (!allowedLeadStatuses.has(status) || !allowedPriorities.has(priority)) throw Error("Invalid status");
  const before = {
    project_title: lead.projectTitle, location: lead.location, scale: lead.scale,
    timeline: lead.timeline, priority: lead.priority, status: lead.status, assigned_to: lead.ownerId,
    product_interest: lead.productInterest, product_interest_other: lead.productInterestOther, project_type: lead.projectType,
  };
  const after: SupabaseRow = {
    ...before, project_title: cleanString(value("projectTitle"),220), location: cleanString(value("location"),220),
    scale: cleanString(value("scale"),220), timeline: cleanString(value("timeline"),220), status, priority, assigned_to: owner,
  };
  if (owner !== lead.ownerId) after.assigned_at = owner ? new Date().toISOString() : null;
  if (form.has("productInterest")) {
    const product = canonicalizeProductDirection(value("productInterest"));
    if (!product) throw Error("Invalid product");
    after.product_interest = product;
    after.product_interest_other = cleanRequiredOtherDetail(form.get("productInterestOther"),product==="Інше","Product");
    const model = cleanString(form.get("projectType"),220);
    after.project_type = model==="Інше" ? "Інше: "+cleanRequiredOtherDetail(form.get("projectTypeOther"),true,"Model") : model;
  }
  return saveStage(lead, before, after, actor, form);
}

export async function updateAdminLeadStatus({
  publicId,
  status,
  actorName,
}: {
  publicId: string;
  status: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    throw new Error("Lead not found");
  }

  const nextStatus = cleanString(status, 80);

  if (!nextStatus || !allowedLeadStatuses.has(nextStatus)) {
    throw new Error("Invalid lead status");
  }

  if (nextStatus === lead.status) {
    return { updated: false };
  }

  await updateRows("leads", { id: lead.id }, {
    status: nextStatus,
  });

  await insertAdminEvent({
    lead,
    eventType: "lead_updated",
    metadata: {
      changed_fields: ["status"],
      before: {
        status: lead.status,
      },
      after: {
        status: nextStatus,
      },
      actor: cleanActorName(actorName),
    },
  });

  await syncAdminLeadDealToLeeloo(lead.publicId);

  return { updated: true };
}

export async function setAdminLeadArchived({
  publicId,
  archived,
  expectedVersion,
  reason,
  note,
  actorName,
}: {
  publicId: string;
  archived: boolean;
  expectedVersion?:string;
  reason?: unknown;
  note?: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (expectedVersion && lead.updatedAt!==expectedVersion)throw Error("Stale card");
  if (lead.isArchived === archived) {
    return { updated: false, leelooSync: null };
  }

  const changedAt = new Date().toISOString();
  const actor = cleanActorName(actorName);
  const archiveReason = cleanString(reason, 40) as ArchiveReason | null;
  const archiveNote = cleanString(note, 500);

  if (archived && (!archiveReason || !allowedArchiveReasons.has(archiveReason))) {
    throw new Error("Archive reason is required");
  }

  const nextStatus = archived && archiveReason ? archiveReasonStatuses[archiveReason] ?? null : null;

  if (archiveReason === "completed" && lead.status !== "won") {
    throw new Error("Completed archive reason requires won lead");
  }

  if (lead.status === "won" && nextStatus && nextStatus !== lead.status) {
    throw new Error("Won lead requires a non-status-changing archive reason");
  }

  const saved = await updateRows("leads", { id: lead.id, ...(expectedVersion?{updated_at:expectedVersion}:{}) }, {
    archived_at: archived ? changedAt : null,
    archived_by: archived ? actor : null,
    archive_reason: archived ? archiveReason : null,
    archive_note: archived ? archiveNote : null,
    ...(nextStatus ? { status: nextStatus } : {}),
  });

  if(expectedVersion && saved.length!==1)throw Error("Stale card");
  await insertAdminEvent({
    lead,
    eventType: archived ? "lead_archived" : "lead_restored",
    metadata: {
      archived,
      actor,
      changed_at: changedAt,
      reason: archived ? archiveReason : lead.archiveReason,
      note: archived ? archiveNote : lead.archiveNote,
      status_before: lead.status,
      status_after: nextStatus ?? lead.status,
      leeloo_status_change_requested: Boolean(nextStatus),
    },
  });

  const leelooSync = nextStatus
    ? await syncAdminLeadDealToLeeloo(lead.publicId)
    : null;

  return { updated: true, leelooSync };
}

export async function updateAdminClientFields({
  publicId,
  name,
  company,
  clientType,
  clientTypeOther,
  relationshipStatus,
  relationshipStatusOther,
  note,
  actorName,
}: {
  publicId: string;
  name: unknown;
  company: unknown;
  clientType: unknown;
  clientTypeOther: unknown;
  relationshipStatus: unknown;
  relationshipStatusOther: unknown;
  note?: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    throw new Error("Lead not found");
  }

  const nextClientType = cleanString(clientType, 80) ?? "unknown";
  const nextRelationshipStatus = cleanString(relationshipStatus, 80) ?? "regular";

  if (!allowedClientTypes.has(nextClientType)) {
    throw new Error("Invalid client type");
  }

  if (!allowedRelationshipStatuses.has(nextRelationshipStatus)) {
    throw new Error("Invalid relationship status");
  }

  const nextClientTypeOther = cleanRequiredOtherDetail(
    clientTypeOther,
    nextClientType === "other",
    "Client type",
  );
  const nextRelationshipStatusOther = cleanRequiredOtherDetail(
    relationshipStatusOther,
    nextRelationshipStatus === "other",
    "Relationship status",
  );

  const before = {
    name: lead.client.name,
    company: lead.client.company,
    client_type: lead.client.clientType ?? "unknown",
    client_type_other: lead.client.clientTypeOther,
    relationship_status: lead.client.relationshipStatus,
    relationship_status_other: lead.client.relationshipStatusOther,
  };
  const after = {
    name: cleanString(name, 160),
    company: cleanString(company, 180),
    client_type: nextClientType,
    client_type_other: nextClientTypeOther,
    relationship_status: nextRelationshipStatus,
    relationship_status_other: nextRelationshipStatusOther,
  };
  const fields = changedFields(before, after);
  const managerNote = cleanString(note, 1200);

  if (!fields.length && !managerNote) {
    return { updated: false };
  }

  if (fields.length) {
    await updateRows("clients", { id: lead.client.id }, after);
  }

  await insertAdminEvent({
    lead,
    eventType: "client_updated",
    metadata: {
      changed_fields: fields,
      before,
      after,
      note: managerNote,
      actor: cleanActorName(actorName),
    },
  });

  const classificationFields = new Set([
    "client_type",
    "client_type_other",
    "relationship_status",
    "relationship_status_other",
  ]);

  if (
    isLeelooConfigured() &&
    fields.some((field) => classificationFields.has(field))
  ) {
    try {
      const contextSync = await syncLeelooClientContextsForClient({
        clientId: lead.client.id,
      });

      if (contextSync.pushed > 0) {
        await insertAdminEvent({
          lead,
          eventType: "leeloo_client_context_synced",
          metadata: {
            direction: "crm_to_leeloo",
            pushed: contextSync.pushed,
            unchanged: contextSync.unchanged,
            people: contextSync.people,
          },
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error
        ? error.message.slice(0, 1000)
        : "Unknown error";

      console.error("Leeloo client classification context sync failed", error);
      await insertAdminEvent({
        lead,
        eventType: "leeloo_context_sync_failed",
        metadata: {
          error: errorMessage,
          direction: "crm_to_leeloo",
          reason: "client_classification_changed",
        },
      });
    }
  }

  return { updated: true };
}

export async function addAdminLeadNote({
  publicId,
  text,
  actorName,
}: {
  publicId: string;
  text: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const noteText = cleanString(text, 2400);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!noteText) {
    throw new Error("Note text is required");
  }

  await insertAdminEvent({
    lead,
    eventType: "manager_note",
    metadata: {
      text: noteText,
      actor: cleanActorName(actorName),
    },
  });
}

async function setMainContact(clientId:string, type:string, id:string) {
  // Promote the chosen record first. A failed operation must not leave the client with no contact.
  const selected = await updateRows("client_contacts",{client_id:clientId,contact_type:type,id},{is_primary:true});
  if (!selected.length) throw new Error("Contact missing");
  const others = await selectRows("client_contacts",new URLSearchParams({
    select:"id",client_id:"eq."+clientId,contact_type:"eq."+type,id:"neq."+id,is_primary:"eq.true",
  }));
  await Promise.all(others.map(c=>updateRows("client_contacts",{client_id:clientId,contact_type:type,id:String(c.id)},{is_primary:false})));
}

export async function editAdminContact(publicId:string,form:FormData,actor:string) {
  const lead = await getAdminLeadDetails(publicId);
  const contact = lead?.contacts.find(c=>c.id===form.get("contactId"));
  if(!lead || !contact) throw new Error("Contact missing");
  const action = form.get("operation");
  if(action==="primary") await setMainContact(lead.client.id,contact.type,contact.id);
  else if(action==="label") {
    const next = cleanString(form.get("label"),180);
    const handle = contact.type==="telegram" ? contact.label?.match(/@[a-zA-Z0-9_]+/)?.[0] : null;
    const label = handle && !next?.includes(handle) ? [next,handle].filter(Boolean).join(" ") : next;
    await updateRows("client_contacts",{id:contact.id,client_id:lead.client.id},{label});
  } else throw new Error("Unknown contact operation");
  await insertAdminEvent({lead,eventType:action==="primary"?"contact_primary_changed":"contact_label_changed",
    metadata:{actor,contact_id:contact.id,contact_type:contact.type}});
}

export async function addAdminClientContact({
  publicId,
  contactType,
  contactValue,
  label,
  isPrimary,
  actorName,
}: {
  publicId: string;
  contactType: unknown;
  contactValue: unknown;
  label?: unknown;
  isPrimary?: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const nextContactType = cleanString(contactType, 40);
  const rawValue = cleanString(contactValue, 220);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!nextContactType || !allowedContactTypes.has(nextContactType)) {
    throw new Error("Invalid contact type");
  }

  if (!rawValue) {
    throw new Error("Contact value is required");
  }

  const normalizedValue = normalizeContactValue(nextContactType, rawValue);
  if (nextContactType==="email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedValue)) return "invalid";
  if (["phone","viber","whatsapp"].includes(nextContactType) && !/^\+\d{6,15}$/.test(normalizedValue)) return "invalid";
  if (lead.contacts.some(c=>contactKey(c.type,c.value)===contactKey(nextContactType,normalizedValue))) return "duplicate";
  let inserted;
  try {
    inserted = await insertRows("client_contacts", {
      client_id: lead.client.id,
      contact_type: nextContactType,
      contact_value: normalizedValue,
      label: cleanString(label, 220),
      is_primary: false,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("duplicate key")) return "duplicate";
    throw error;
  }
  if (!inserted[0]) return "duplicate";
  if(isPrimary==="on") await setMainContact(lead.client.id,nextContactType,String(inserted[0].id));

  await insertAdminEvent({
    lead,
    eventType: "contact_added",
    metadata: {
      contact_type: nextContactType,
      contact_value: normalizedValue,
      label: cleanString(label, 220),
      is_primary: isPrimary === "on",
      actor: cleanActorName(actorName),
    },
  });
}

async function findClientByContact(contactType: string, contactValue: string) {
  const rows = await selectRows(
    "client_contacts",
    new URLSearchParams({
      select:
        "client_id,clients(id,public_id,name,company,client_type,client_type_other,relationship_status,relationship_status_other)",
      contact_type: `eq.${contactType}`,
      contact_value: `eq.${contactValue}`,
      limit: "1",
    }),
  );
  const row = rows[0];
  const clientId = asString(row?.client_id);

  if (!clientId) {
    return null;
  }

  const client = asRecord(row.clients);

  return {
    id: clientId,
    publicId: asString(client?.public_id),
    name: asString(client?.name),
    company: asString(client?.company),
    clientType: asString(client?.client_type),
    clientTypeOther: asString(client?.client_type_other),
    relationshipStatus: asString(client?.relationship_status) ?? "regular",
    relationshipStatusOther: asString(client?.relationship_status_other),
  };
}

export type AdminClientLookupCandidate = {
  id: string;
  publicId: string | null;
  name: string | null;
  company: string | null;
  clientType: string | null;
  clientTypeOther: string | null;
  relationshipStatus: string;
  relationshipStatusOther: string | null;
  matchedBy: string[];
  leads: Array<{ publicId: string; status: string; productInterest: string | null }>;
};

export async function lookupAdminClientCandidates({
  phone,
  email,
  telegram,
  viber,
}: {
  phone?: unknown;
  email?: unknown;
  telegram?: unknown;
  viber?: unknown;
}) {
  const rawContacts = [
    ["phone", cleanString(phone, 220)],
    ["email", cleanString(email, 220)],
    ["telegram", cleanString(telegram, 220)],
    ["viber", cleanString(viber, 220)],
  ] as const;
  const contacts = rawContacts.flatMap(([type, value]) =>
    value ? [{ type, value: normalizeContactValue(type, value) }] : [],
  );
  const candidates = new Map<string, AdminClientLookupCandidate>();

  for (const contact of contacts) {
    const client = await findClientByContact(contact.type, contact.value);

    if (!client) {
      continue;
    }

    const current = candidates.get(client.id);

    if (current) {
      current.matchedBy.push(contact.type);
      continue;
    }

    candidates.set(client.id, {
      ...client,
      matchedBy: [contact.type],
      leads: [],
    });
  }

  for (const candidate of candidates.values()) {
    const leadRows = await selectRows(
      "leads",
      new URLSearchParams({
        select: "public_id,status,product_interest",
        client_id: `eq.${candidate.id}`,
        order: "created_at.desc",
        limit: "10",
      }),
    );

    candidate.leads = leadRows.flatMap((row) => {
      const publicId = asString(row.public_id);
      const status = asString(row.status);

      return publicId && status
        ? [{ publicId, status, productInterest: asString(row.product_interest) }]
        : [];
    });
  }

  return Array.from(candidates.values());
}

async function createAdminClient({
  name,
  company,
  clientType,
  clientTypeOther,
  relationshipStatus,
  relationshipStatusOther,
}: {
  name: string | null;
  company: string | null;
  clientType: string;
  clientTypeOther: string | null;
  relationshipStatus: string;
  relationshipStatusOther: string | null;
}) {
  const rows = await insertRows("clients", {
    public_id: createPublicId("TXC"),
    name,
    company,
    client_type: clientType,
    client_type_other: clientTypeOther,
    relationship_status: relationshipStatus,
    relationship_status_other: relationshipStatusOther,
  });
  const row = rows[0];
  const id = asString(row?.id);

  if (!id) {
    throw new Error("Created client id is missing");
  }

  return {
    id,
    publicId: asString(row.public_id),
    name,
    company,
    clientType,
    clientTypeOther,
    relationshipStatus,
    relationshipStatusOther,
  };
}

async function insertClientContactSafely({
  clientId,
  contactType,
  contactValue,
  label,
  isPrimary,
}: {
  clientId: string;
  contactType: string;
  contactValue: string;
  label: string | null;
  isPrimary: boolean;
}) {
  try {
    const primary = isPrimary && await selectRows("client_contacts",new URLSearchParams({
      select:"id", client_id:"eq."+clientId, contact_type:"eq."+contactType, is_primary:"eq.true",limit:"1",
    }));
    await insertRows("client_contacts", {
      client_id: clientId,
      contact_type: contactType,
      contact_value: contactValue,
      label,
      is_primary: primary && primary.length===0,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (!message.includes("duplicate key")) {
      throw error;
    }
  }
}

export async function createManualAdminLead({
  ownerId,
  name,
  company,
  clientType,
  clientTypeOther,
  relationshipStatus,
  relationshipStatusOther,
  phone,
  email,
  telegram,
  viber,
  sourceKind,
  sourceKindOther,
  productInterest,
  productInterestOther,
  projectTitle,
  projectType,
  projectTypeOther,
  scale,
  location,
  timeline,
  status,
  priority,
  proposalAmount,
  proposalCurrency,
  specialTermsValue,
  specialTermsUnit,
  wonAmount,
  wonCurrency,
  note,
}: {
  ownerId?: string;
  name: unknown;
  company: unknown;
  clientType: unknown;
  clientTypeOther: unknown;
  relationshipStatus: unknown;
  relationshipStatusOther: unknown;
  phone: unknown;
  email: unknown;
  telegram: unknown;
  viber: unknown;
  sourceKind: unknown;
  sourceKindOther: unknown;
  productInterest: unknown;
  productInterestOther: unknown;
  projectTitle: unknown;
  projectType: unknown;
  projectTypeOther: unknown;
  scale: unknown;
  location: unknown;
  timeline: unknown;
  status: unknown;
  priority: unknown;
  proposalAmount: unknown;
  proposalCurrency: unknown;
  specialTermsValue: unknown;
  specialTermsUnit: unknown;
  wonAmount: unknown;
  wonCurrency: unknown;
  note: unknown;
}) {
  const cleanName = cleanString(name, 160);
  const cleanCompany = cleanString(company, 180);
  const cleanClientType = cleanString(clientType, 80);
  const cleanRelationshipStatus = cleanString(relationshipStatus, 80);
  const cleanPhone = cleanString(phone, 220);
  const cleanEmail = cleanString(email, 220);
  const cleanTelegram = cleanString(telegram, 220);
  const cleanViber = cleanString(viber, 220);
  const cleanStatus = cleanString(status, 80);
  const cleanPriority = cleanString(priority, 40) ?? "warm";
  const cleanProductInterest = canonicalizeProductDirection(cleanString(productInterest, 220));
  const cleanProjectTitle = cleanString(projectTitle, 220);
  const cleanSourceKind = cleanString(sourceKind, 80);
  const cleanProposalAmount = cleanMoneyAmount(proposalAmount);
  const cleanProposalCurrency = cleanProposalAmount === null ? null : cleanCurrency(proposalCurrency) ?? "UAH";
  const cleanSpecialTermsValue = cleanMoneyAmount(specialTermsValue);
  const cleanSpecialTermsUnit = cleanSpecialTermsValue === null
    ? null
    : normalizeSpecialTermsUnit(specialTermsUnit) ?? "percent";
  const cleanWonAmount = cleanMoneyAmount(wonAmount);
  const cleanWonCurrency = cleanWonAmount === null ? null : cleanCurrency(wonCurrency) ?? "UAH";

  if (!cleanClientType || !allowedClientTypes.has(cleanClientType)) {
    throw new Error("Invalid client type");
  }

  if (!cleanRelationshipStatus || !allowedRelationshipStatuses.has(cleanRelationshipStatus)) {
    throw new Error("Invalid relationship status");
  }

  if (!cleanStatus || !allowedLeadStatuses.has(cleanStatus)) {
    throw new Error("Invalid lead status");
  }

  if (!allowedPriorities.has(cleanPriority)) {
    throw new Error("Invalid lead priority");
  }

  if (!cleanProductInterest || !productDirectionOptions.includes(cleanProductInterest as (typeof productDirectionOptions)[number])) {
    throw new Error("Product interest is required");
  }

  if (!cleanSourceKind || !allowedManualSourceKinds.has(cleanSourceKind)) {
    throw new Error("Invalid source kind");
  }

  const cleanClientTypeOther = cleanRequiredOtherDetail(
    clientTypeOther,
    cleanClientType === "other",
    "Client type",
  );
  const cleanRelationshipStatusOther = cleanRequiredOtherDetail(
    relationshipStatusOther,
    cleanRelationshipStatus === "other",
    "Relationship status",
  );
  const cleanSourceKindOther = cleanRequiredOtherDetail(
    sourceKindOther,
    cleanSourceKind === "other",
    "Source kind",
  );
  const cleanProductInterestOther = cleanRequiredOtherDetail(
    productInterestOther,
    cleanProductInterest === "Інше",
    "Product interest",
  );
  const cleanProjectType = cleanString(projectType, 220);
  const cleanProjectTypeOther = cleanRequiredOtherDetail(
    projectTypeOther,
    cleanProjectType === "Інше",
    "Product model",
  );
  const resolvedProjectType = cleanProjectType === "Інше"
    ? `Інше: ${cleanProjectTypeOther}`
    : cleanProjectType;

  if (cleanSpecialTermsUnit === "percent" && cleanSpecialTermsValue !== null && cleanSpecialTermsValue > 100) {
    throw new Error("Percent special terms cannot exceed 100");
  }

  const normalizedPhone = cleanPhone ? normalizeContactValue("phone", cleanPhone) : null;
  const normalizedEmail = cleanEmail ? normalizeContactValue("email", cleanEmail) : null;
  const normalizedTelegram = cleanTelegram ? normalizeContactValue("telegram", cleanTelegram) : null;
  const normalizedViber = cleanViber ? normalizeContactValue("viber", cleanViber) : null;

  if (!normalizedPhone && !normalizedEmail && !cleanTelegram && !cleanViber) {
    throw new Error("At least one contact is required");
  }

  const matchedClients = [
    normalizedPhone ? await findClientByContact("phone", normalizedPhone) : null,
    normalizedEmail ? await findClientByContact("email", normalizedEmail) : null,
    normalizedTelegram ? await findClientByContact("telegram", normalizedTelegram) : null,
    normalizedViber ? await findClientByContact("viber", normalizedViber) : null,
  ].filter((client): client is NonNullable<typeof client> => client !== null);
  const uniqueMatchedClients = new Map(matchedClients.map((client) => [client.id, client]));

  if (uniqueMatchedClients.size > 1) {
    throw new Error("Contacts belong to different existing clients");
  }

  const existingClient = uniqueMatchedClients.values().next().value ?? null;

  if (existingClient) {
    await updateRows(
      "clients",
      { id: existingClient.id },
      {
        client_type: cleanClientType,
        client_type_other: cleanClientTypeOther,
        relationship_status: cleanRelationshipStatus,
        relationship_status_other: cleanRelationshipStatusOther,
      },
    );
  }

  const client =
    (existingClient
      ? {
          ...existingClient,
          clientType: cleanClientType,
          clientTypeOther: cleanClientTypeOther,
          relationshipStatus: cleanRelationshipStatus,
          relationshipStatusOther: cleanRelationshipStatusOther,
        }
      : null) ??
    (await createAdminClient({
      name: cleanName,
      company: cleanCompany,
      clientType: cleanClientType,
      clientTypeOther: cleanClientTypeOther,
      relationshipStatus: cleanRelationshipStatus,
      relationshipStatusOther: cleanRelationshipStatusOther,
    }));

  const contactLabelBase = cleanName ?? cleanCompany ?? "Ручна заявка";
  const contactsToInsert = [
    normalizedPhone
      ? {
          contactType: "phone",
          contactValue: normalizedPhone,
          label: `Телефон: ${contactLabelBase}`,
          isPrimary: true,
        }
      : null,
    normalizedEmail
      ? {
          contactType: "email",
          contactValue: normalizedEmail,
          label: `Email: ${contactLabelBase}`,
          isPrimary: !normalizedPhone,
        }
      : null,
    normalizedTelegram
      ? {
          contactType: "telegram",
          contactValue: normalizedTelegram,
          label: `Telegram: ${contactLabelBase}`,
          isPrimary: !normalizedPhone && !normalizedEmail,
        }
      : null,
    normalizedViber
      ? {
          contactType: "viber",
          contactValue: normalizedViber,
          label: `Viber: ${contactLabelBase}`,
          isPrimary: !normalizedPhone && !normalizedEmail && !cleanTelegram,
        }
      : null,
  ].filter(Boolean) as Array<{
    contactType: string;
    contactValue: string;
    label: string;
    isPrimary: boolean;
  }>;

  for (const contact of contactsToInsert) {
    await insertClientContactSafely({
      clientId: client.id,
      contactType: contact.contactType,
      contactValue: contact.contactValue,
      label: contact.label,
      isPrimary: contact.isPrimary,
    });
  }

  const leadRows = await insertRows("leads", {
    public_id: await createLeadPublicId(),
    client_id: client.id,
    ...(ownerId ? {assigned_to:ownerId,assigned_at:new Date().toISOString()} : {}),
    source_page: "manual",
    source_cta: "manual_create",
    initial_channel: "admin",
    product_interest: cleanProductInterest,
    product_interest_other: cleanProductInterestOther,
    project_title: cleanProjectTitle,
    project_type: resolvedProjectType,
    scale: cleanString(scale, 220),
    location: cleanString(location, 220),
    timeline: cleanString(timeline, 220),
    status: cleanStatus,
    priority: cleanPriority,
    proposal_amount: cleanProposalAmount,
    proposal_currency: cleanProposalCurrency,
    special_terms_value: cleanSpecialTermsValue,
    special_terms_unit: cleanSpecialTermsUnit,
    won_amount: cleanWonAmount,
    won_currency: cleanWonCurrency,
  });
  const leadRow = leadRows[0];
  const leadId = asString(leadRow?.id);
  const leadPublicId = asString(leadRow?.public_id);

  if (!leadId || !leadPublicId) {
    throw new Error("Created lead id is missing");
  }

  await insertRows("lead_events", {
    client_id: client.id,
    lead_id: leadId,
    event_type: "manual_lead_created",
    channel: "admin",
    source_page: "manual",
    source_cta: "manual_create",
    metadata: {
      source_kind: cleanSourceKind,
      source_kind_other: cleanSourceKindOther,
      project_title: cleanProjectTitle,
      note: cleanString(note, 2400),
      created_by: "admin",
      client_was_created: !existingClient,
      client_type: client.clientType,
      client_type_other: client.clientTypeOther,
      relationship_status: client.relationshipStatus,
      relationship_status_other: client.relationshipStatusOther,
      contacts_added: contactsToInsert.map((contact) => contact.contactType),
    },
  });

  return {
    leadPublicId,
    clientWasCreated: !existingClient,
  };
}

function validateAdminUploadMetadata({
  fileName,
  fileSize,
  fileCategory,
}: {
  fileName: string;
  fileSize: number;
  fileCategory: unknown;
}, allowInternal = false) {
  const category = cleanString(fileCategory, 80) ?? "other";

  if (!fileName || fileSize <= 0) {
    throw new Error("File is required");
  }

  if (!Number.isSafeInteger(fileSize) || fileSize > maxUploadBytes) {
    throw new Error("File is too large");
  }

  const fileExtension = getFileExtension(fileName);

  if (!fileExtension || !uploadExtensions.has(fileExtension)) {
    throw new Error("File format is not allowed");
  }

  if (!allowedAdminFileCategories.has(category) && !(allowInternal && category === "internal_calculation")) {
    throw new Error("Invalid file category");
  }

  return category;
}

async function recordAdminLeadFile({
  lead,
  fileName,
  fileType,
  fileSize,
  bucket,
  storagePath,
  category,
  actor,
}: {
  lead: AdminLeadDetails;
  fileName: string;
  fileType: string | null;
  fileSize: number;
  bucket: string;
  storagePath: string;
  category: string;
  actor: string;
}) {
  const existingRows = await selectRows(
    "lead_files",
    new URLSearchParams({
      select: "id",
      lead_id: `eq.${lead.id}`,
      storage_bucket: `eq.${bucket}`,
      storage_path: `eq.${storagePath}`,
      limit: "1",
    }),
  );

  const existingId = asString(existingRows[0]?.id);
  if (existingId) return existingId;
  let inserted;
  try {
    inserted = await insertRows("lead_files", {
      client_id: lead.client.id,
      lead_id: lead.id,
      file_name: fileName,
      file_type: fileType,
      file_size: fileSize,
      storage_bucket: bucket,
      storage_path: storagePath,
      file_category: category,
      source: "admin",
      uploaded_by: "manager",
    });
  } catch (error) {
    await deleteStorageObject(bucket, storagePath);
    throw error;
  }

  try {
    await insertAdminEvent({
      lead,
      eventType: "file_uploaded",
      metadata: {
        file_name: fileName,
        file_type: fileType,
        file_size: fileSize,
        file_category: category,
        storage_bucket: bucket,
        storage_path: storagePath,
        actor,
      },
    });
  } catch (error) {
    console.error("Admin lead file event insert failed", error);
  }
  const id = asString(inserted[0]?.id);
  if (!id) throw new Error("Missing file ID");
  return id;
}

type AdminUploadReceipt = {
  v: 1;
  publicId: string;
  leadId: string;
  clientId: string;
  bucket: string;
  storagePath: string;
  fileName: string;
  fileType: string | null;
  fileSize: number;
  fileCategory: string;
  expiresAt: number;
};

function getAdminUploadReceiptSecret() {
  const { serviceRoleKey } = getSupabaseConfig();
  return createHash("sha256").update(`timberx-admin-upload:${serviceRoleKey}`).digest();
}

function createAdminUploadReceipt(payload: AdminUploadReceipt) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", getAdminUploadReceiptSecret())
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${signature}`;
}

function parseAdminUploadReceipt(receipt: unknown): AdminUploadReceipt {
  if (typeof receipt !== "string" || receipt.length > 8_000) {
    throw new Error("Upload receipt is invalid");
  }

  const [encoded, signature, extra] = receipt.split(".");

  if (!encoded || !signature || extra) {
    throw new Error("Upload receipt is invalid");
  }

  const expected = createHmac("sha256", getAdminUploadReceiptSecret())
    .update(encoded)
    .digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new Error("Upload receipt is invalid");
  }

  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AdminUploadReceipt;

  if (
    payload.v !== 1 ||
    !payload.publicId ||
    !payload.leadId ||
    !payload.clientId ||
    !payload.bucket ||
    !payload.storagePath ||
    !payload.fileName ||
    !Number.isFinite(payload.fileSize) ||
    !payload.fileCategory ||
    !Number.isFinite(payload.expiresAt) ||
    payload.expiresAt <= Date.now()
  ) {
    throw new Error("Upload receipt is expired or invalid");
  }

  return payload;
}

function getDirectStorageUrl(supabaseUrl: string) {
  const url = new URL(supabaseUrl);

  if (url.hostname.endsWith(".supabase.co")) {
    url.hostname = url.hostname.replace(/\.supabase\.co$/, ".storage.supabase.co");
  }

  return url.origin;
}

export async function prepareAdminLeadFileUploads({
  publicId, files, fileCategory,
}: {
  publicId: string;
  files: { name: string; size: number; type: string; category?: string }[];
  fileCategory: string;
}, pilot = false) {
  const { error } = checkUploadBatch(files);
  if (error) throw new Error(error);
  const validated = files.map(file => {
    const fileName = cleanString(file.name, 255) ?? "";
    const category = validateAdminUploadMetadata({ fileName, fileSize: file.size, fileCategory: file.category ?? fileCategory }, pilot);
    return { fileName, fileSize: file.size, fileType: cleanString(file.type, 255), category };
  });
  const lead = await getAdminLeadDetails(publicId);
  if (!lead || (pilot && lead.isArchived)) throw new Error("Lead not found");
  const bucket = await ensureLeadFilesBucket();
  const intents = [];
  for (let i = 0; i < validated.length; i += 5) {
    intents.push(...await Promise.all(validated.slice(i, i + 5).map(file =>
      signAdminUpload(lead, bucket, file))));
  }
  return intents;
}

async function signAdminUpload(lead: AdminLeadDetails, bucket: string, {
  fileName: cleanFileName, fileType: cleanFileType, fileSize: numericFileSize, category,
}: { fileName: string; fileType: string | null; fileSize: number; category: string }) {
  const safeFileName = sanitizeFileName(cleanFileName);
  const storagePath = `${lead.publicId}/${Date.now()}-${randomBytes(4).toString("hex")}-${safeFileName}`;
  const response = await storageRequest(
    `/object/upload/sign/${encodeURIComponent(bucket)}/${encodeStoragePath(storagePath)}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-upsert": "false",
      },
      body: JSON.stringify({}),
      cache: "no-store",
    },
  );
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase signed upload creation failed: ${response.status} ${responseText}`);
  }

  const uploadPayload = JSON.parse(responseText) as { token?: string };

  if (!uploadPayload.token) {
    throw new Error("Supabase signed upload token is missing");
  }

  const receiptPayload: AdminUploadReceipt = {
    v: 1,
    publicId: lead.publicId,
    leadId: lead.id,
    clientId: lead.client.id,
    bucket,
    storagePath,
    fileName: cleanFileName,
    fileType: cleanFileType,
    fileSize: numericFileSize,
    fileCategory: category,
    expiresAt: Date.now() + 2 * 60 * 60 * 1000,
  };
  const { url } = getSupabaseConfig();

  return {
    endpoint: `${getDirectStorageUrl(url)}/storage/v1/upload/resumable/sign`,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    token: uploadPayload.token,
    bucket,
    storagePath,
    receipt: createAdminUploadReceipt(receiptPayload),
  };
}

export async function verifyPilotFile(file: AdminLeadFile) {
  if (!file.fileSize || !file.storageBucket || !file.storagePath) return false;
  const response = await storageRequest(
    `/object/info/${encodeURIComponent(file.storageBucket)}/${encodeStoragePath(file.storagePath)}`,
    { method: "GET", cache: "no-store" },
  );
  if (!response.ok) return false;
  const info = await response.json();
  return (asNumber(info.size) ?? asNumber(asRecord(info.metadata)?.size)) === file.fileSize;
}

export async function completeAdminLeadFileUpload({
  receipt,
  actorName,
}: {
  receipt: unknown;
  actorName?: unknown;
}, pilotCode?: string) {
  const payload = parseAdminUploadReceipt(receipt);
  if (pilotCode && payload.publicId !== pilotCode) throw new Error("Lead changed");
  const lead = await getAdminLeadDetails(payload.publicId);

  if (!lead || (pilotCode && lead.isArchived) || lead.id !== payload.leadId || lead.client.id !== payload.clientId) {
    throw new Error("Lead not found");
  }

  const infoResponse = await storageRequest(
    `/object/info/${encodeURIComponent(payload.bucket)}/${encodeStoragePath(payload.storagePath)}`,
    { method: "GET", cache: "no-store" },
  );
  const infoText = await infoResponse.text();

  if (!infoResponse.ok) {
    throw new Error(`Supabase uploaded file verification failed: ${infoResponse.status} ${infoText}`);
  }

  const info = JSON.parse(infoText) as Record<string, unknown>;
  const uploadedSize = asNumber(info.size) ?? asNumber(asRecord(info.metadata)?.size);

  if (pilotCode && uploadedSize === null) throw new Error("Unknown file size");
  if (uploadedSize !== null && uploadedSize !== payload.fileSize) {
    await deleteStorageObject(payload.bucket, payload.storagePath);
    throw new Error("Uploaded file size does not match");
  }

  const fileId = await recordAdminLeadFile({
    lead,
    fileName: payload.fileName,
    fileType: payload.fileType,
    fileSize: payload.fileSize,
    bucket: payload.bucket,
    storagePath: payload.storagePath,
    category: payload.fileCategory,
    actor: cleanActorName(actorName),
  });

  return { ok: true as const, fileId };
}

export async function uploadAdminLeadFile({
  publicId,
  file,
  fileCategory,
  actorName,
}: {
  publicId: string;
  file: File;
  fileCategory: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const actor = cleanActorName(actorName);

  if (!lead) {
    throw new Error("Lead not found");
  }

  const category = validateAdminUploadMetadata({
    fileName: file.name,
    fileSize: file.size,
    fileCategory,
  });

  const bucket = await ensureLeadFilesBucket();
  const safeFileName = sanitizeFileName(file.name);
  const storagePath = `${lead.publicId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeFileName}`;
  const body = await file.arrayBuffer();
  const uploadResponse = await storageRequest(
    `/object/${encodeURIComponent(bucket)}/${encodeStoragePath(storagePath)}`,
    {
      method: "POST",
      headers: {
        "content-type": file.type || "application/octet-stream",
        "x-upsert": "false",
      },
      body,
    },
  );
  const uploadText = await uploadResponse.text();

  if (!uploadResponse.ok) {
    throw new Error(`Supabase storage upload failed: ${uploadResponse.status} ${uploadText}`);
  }

  await recordAdminLeadFile({
    lead,
    fileName: file.name,
    fileType: file.type || null,
    fileSize: file.size,
    bucket,
    storagePath,
    category,
    actor,
  });
}

export async function deleteAdminLeadFile({
  publicId,
  fileId,
  actorName,
}: {
  publicId: string;
  fileId: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const cleanFileId = cleanString(fileId, 120);
  const actor = cleanActorName(actorName);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!cleanFileId) {
    throw new Error("File id is required");
  }

  const file = lead.files.find((item) => item.id === cleanFileId);

  if (!file) {
    throw new Error("File not found");
  }

  // A file can be shared from more than one lead of the same client.
  const [shares,bundles] = await Promise.all([
    selectRows("lead_file_shares",new URLSearchParams({
      select:"file_id,expires_at,revoked_at",file_id:"eq."+file.id,
      revoked_at:"is.null", expires_at:"gt."+new Date().toISOString(),limit:"1",
    })),
    selectRows("lead_events",new URLSearchParams({
      select:"event_type,metadata",client_id:"eq."+lead.client.id,event_type:"eq.document_bundle",
      "metadata->files":"cs."+JSON.stringify([{id:file.id}]),
      "metadata->>expiresAt":"gt."+new Date().toISOString(),limit:"1",
    })),
  ]);
  if (shares.length || bundles.length) return {deleted:false};

  // The RPC rechecks live links under lock and commits the audit entry
  // before the object can be removed. Never retry a rejected delete directly.
  const { url, serviceRoleKey } = getSupabaseConfig();
  const response = await fetch(url + "/rest/v1/rpc/crm_remove_file", {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      authorization: "Bearer " + serviceRoleKey,
      "content-type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
    body: JSON.stringify({
      p_code: lead.publicId, p_file: file.id, p_actor: actor,
      p_bucket: file.storageBucket, p_path: file.storagePath,
    }),
  });
  if (!response.ok || await response.json() !== true) return { deleted: false };
  try {
    await deleteStorageObject(file.storageBucket, file.storagePath);
  } catch {
    // The audit record retains the exact path for storage reconciliation.
    console.error("CRM storage cleanup pending", file.id);
    throw new Error("Запис видалено з картки. Потрібна перевірка очищення сховища.");
  }

  return { deleted: true };
}

const allowedShareDurations = new Set([1, 3, 7, 14, 30]);

export async function revokeDocumentBundle(publicId: string, id: string) {
  const lead = await getAdminLeadDetails(publicId);
  if (!lead || !id) throw new Error("Missing bundle");
  await updateRows("lead_events", {id, lead_id:lead.id, client_id:lead.client.id, event_type:"document_bundle"},
    {event_type:"document_bundle_revoked"});
}

function clientDocumentLabel(fileCategory: string) {
  if (fileCategory === "proposal") {
    return "комерційну пропозицію";
  }

  if (fileCategory === "contract") {
    return "договір";
  }

  if (fileCategory === "invoice") {
    return "рахунок";
  }

  if (fileCategory === "drawing") {
    return "креслення";
  }

  if (fileCategory === "layout") {
    return "планування";
  }

  if (fileCategory === "photo") {
    return "фото";
  }

  if (fileCategory === "technical_task") {
    return "технічне завдання";
  }

  return "документ";
}

function defaultClientDocumentSubject(fileCategory: string, projectTitle: string | null) {
  const subject =
    {
      proposal: "Комерційна пропозиція TimberX",
      contract: "Договір TimberX",
      invoice: "Рахунок TimberX",
      drawing: "Креслення TimberX",
      layout: "Планування TimberX",
      photo: "Фото TimberX",
      technical_task: "Технічне завдання TimberX",
    }[fileCategory] ?? "Документ TimberX";

  return projectTitle ? `${subject} щодо проєкту «${projectTitle}»` : subject;
}

export async function createAdminFileShare({
  publicId,
  fileId,
  expiresInDays,
  actorName,
}: {
  publicId: string;
  fileId: unknown;
  expiresInDays: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const cleanFileId = cleanString(fileId, 120);
  const days = Number(expiresInDays);
  const actor = cleanActorName(actorName);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!cleanFileId) {
    throw new Error("File id is required");
  }

  if (!allowedShareDurations.has(days)) {
    throw new Error("Invalid share duration");
  }

  const file = lead.files.find((item) => item.id === cleanFileId);

  if (!file) {
    throw new Error("File not found");
  }

  if (!clientShareFileCategories.has(file.fileCategory)) {
    throw new Error("File category cannot be shared");
  }

  if (file.share && (file.share.status === "active" || file.share.status === "opened")) {
    return file.share;
  }

  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  // 96 bits keeps time-limited client links unguessable while making them
  // compact enough to display cleanly in email clients.
  const token = randomBytes(12).toString("base64url");
  const inserted = await insertRows("lead_file_shares", {
    client_id: lead.client.id,
    lead_id: lead.id,
    file_id: file.id,
    token,
    expires_at: expiresAt,
    created_by: actor,
  });
  const shareId = asString(inserted[0]?.id);

  if (!shareId) {
    throw new Error("Share insert failed");
  }

  await insertAdminEvent({
    lead,
    eventType: "file_share_created",
    metadata: {
      file_id: file.id,
      file_name: file.fileName,
      file_category: file.fileCategory,
      expires_at: expiresAt,
      actor,
    },
  });

  return {
    id: shareId,
    publicUrl: absoluteUrl(`/d/${token}/`),
    status: "active" as const,
    expiresAt,
    revokedAt: null,
    openCount: 0,
    lastOpenedAt: null,
    createdAt: asString(inserted[0]?.created_at) ?? new Date().toISOString(),
    createdBy: actor,
  };
}

export async function revokeAdminFileShare({
  publicId,
  shareId,
  actorName,
}: {
  publicId: string;
  shareId: unknown;
  actorName?: unknown;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const cleanShareId = cleanString(shareId, 120);
  const actor = cleanActorName(actorName);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!cleanShareId) {
    throw new Error("Share id is required");
  }

  const file = lead.files.find((item) => item.share?.id === cleanShareId);

  if (!file?.share) {
    throw new Error("File share not found");
  }

  if (file.share.status === "revoked") {
    return { revoked: true };
  }

  await updateRows(
    "lead_file_shares",
    { id: cleanShareId, lead_id: lead.id },
    { revoked_at: new Date().toISOString() },
  );

  await insertAdminEvent({
    lead,
    eventType: "file_share_revoked",
    metadata: {
      file_id: file.id,
      file_name: file.fileName,
      file_category: file.fileCategory,
      actor,
    },
  });

  return { revoked: true };
}

export async function sendAdminFileShareViaLeeloo(publicId: string, form: FormData, actorName: string | null) {
  const keys = [...new Set(form.getAll("recipientKey"))];
  const lead = await getAdminLeadDetails(publicId);
  const shareId = form.get("shareId");
  const share = lead?.files.find(file => file.share?.id === shareId)?.share;
  if (!lead || !share || !keys.length) throw new Error("Document recipient missing or changed");
  const selected = keys.map(key => {
    const recipient = lead.recipients.find(item => item.available && item.key === key);
    if (!recipient) throw new Error("Document recipient missing or changed");
    const mode = form.get(recipient.email ? "emailMode" : "chatMode");
    if (mode !== "document" && mode !== "text") throw new Error("Document recipient missing or changed");
    const textOnly = mode === "text";
    const text = form.get(recipient.email ? (textOnly ? "emailText" : "emailNote") : "messageText");
    if (textOnly && (typeof text !== "string" || !text.trim() || text.length > 2000 ||
      /\/(?:d|documents)\/[\w-]{16,}/.test(text))) throw new Error("Invalid plain message");
    if (!textOnly && !recipient.email && (typeof text !== "string" || !text.includes(share.publicUrl))) {
      throw new Error("Message must include the secure link");
    }
    const previous = share.deliveries.find(item => item.accountId === recipient.accountId && item.textOnly === textOnly);
    if (previous?.status === "sent" && !form.getAll("confirmResend").includes(key)) {
      throw new Error("Document recipient already sent");
    }
    return { ...recipient, textOnly, text };
  });
  const emails = selected.filter(item => item.email).map(item => item.address?.toLowerCase());
  if (new Set(emails).size !== emails.length) throw new Error("Document recipient duplicated");
  const errors: unknown[] = [];
  // Never announce an email before Leeloo has accepted all requested documents.
  selected.sort((a, b) => Number(a.textOnly) - Number(b.textOnly));
  let documentFailed = false;
  for (const recipient of selected) {
    if (recipient.textOnly && documentFailed) throw new Error("Notification skipped");
    try {
      const result = await sendToRecipient({
        publicId, shareId, actorName, recipientKey: recipient.key,
        messageText: recipient.text,
        textOnly: recipient.textOnly,
        emailSubject: form.get("emailSubject"),
        forceResend: form.getAll("confirmResend").includes(recipient.key),
      });
      if (result.duplicate) throw new Error("Document recipient busy");
    } catch (error) {
      if (!recipient.textOnly) documentFailed = true;
      errors.push(error);
    }
  }
  if (errors.length) {
    if (selected.length === 1) throw errors[0];
    throw new Error("Batch incomplete");
  }
}

async function sendToRecipient({
  textOnly,
  publicId,
  recipientKey,
  shareId,
  messageText,
  emailSubject,
  actorName,
  forceResend = false,
}: {
  textOnly: boolean;
  publicId: string;
  recipientKey: unknown;
  shareId: unknown;
  messageText: unknown;
  emailSubject?: unknown;
  actorName?: unknown;
  forceResend?: boolean;
}) {
  const lead = await getAdminLeadDetails(publicId);
  const cleanShareId = cleanString(shareId, 120);
  const cleanMessage = cleanString(messageText, 2000) ?? "";
  const submittedEmailSubject = cleanString(emailSubject, 200);
  const actor = cleanActorName(actorName);

  if (!lead) {
    throw new Error("Lead not found");
  }

  if (!cleanShareId) {
    throw new Error("Share is required");
  }

  const recipient = lead.recipients.find(item => item.available && item.key === recipientKey);
  if (!recipient) throw new Error("Document recipient missing or changed");

  const file = lead.files.find((item) => item.share?.id === cleanShareId);

  if (!file?.share) {
    throw new Error("File share not found");
  }

  if (!clientShareFileCategories.has(file.fileCategory)) {
    throw new Error("File category cannot be sent to a client");
  }

  if (file.share.status !== "active" && file.share.status !== "opened") {
    throw new Error("File share is not active");
  }

  const secureDocumentPath = new URL(file.share.publicUrl).pathname;

  const isEmailChannel = isLeelooEmailChannel(recipient.channelType);
  const cleanEmailSubject =
    submittedEmailSubject ?? defaultClientDocumentSubject(file.fileCategory, lead.projectTitle);

  if (!textOnly && !isEmailChannel && !cleanMessage.includes(secureDocumentPath)) {
    throw new Error("Message must include the secure link");
  }

  const deliverySummary = isEmailChannel && !textOnly
    ? `${cleanEmailSubject}\n${cleanMessage ? `${cleanMessage}\n` : ""}${file.share.publicUrl}`
    : cleanMessage;

  const idempotencyKey = createHash("sha256")
    .update(`${file.share.id}:${recipient.accountId}:${deliverySummary}`)
    .digest("hex");
  const existingRows = await selectRows(
    "lead_file_deliveries",
    new URLSearchParams({
      select: "id,status,attempt_count,account_id",
      share_id: `eq.${file.share.id}`,
      limit: "1",
    }),
  );
  const existing = existingRows[0];
  let deliveryId = asString(existing?.id);
  const existingStatus = asString(existing?.status);
  const lastAttempt = file.share.deliveries[0];
  if (existing && (existing.account_id !== lastAttempt?.accountId ||
      existing.attempt_count !== lastAttempt.attemptCount || existingStatus !== lastAttempt.status)) {
    throw new Error("Document recipient busy");
  }

  const previous = file.share.deliveries.find(item => item.accountId === recipient.accountId && item.textOnly === textOnly);
  // Before multi-recipient sending, only the mutable delivery row held the text.
  const previousDelivery = lastAttempt && lastAttempt !== previous ? {
    text_only: lastAttempt.textOnly,
    id: lastAttempt.id,
    share_id: file.share.id,
    account_id: lastAttempt.accountId,
    recipient: lastAttempt.recipient,
    status: lastAttempt.status,
    message_text: lastAttempt.messageText,
    sent_at: lastAttempt.sentAt,
    created_at: lastAttempt.createdAt,
  } : undefined;
  if (previous?.status === "sent" && !forceResend) {
    return { status: existingStatus, duplicate: true };
  }

  if (deliveryId && existingStatus === "queued") {
    return { status: existingStatus, duplicate: true };
  }

  if (deliveryId) {
    const claimed = await updateRows(
      "lead_file_deliveries",
      { id: deliveryId, status: String(existingStatus), attempt_count: String(existing?.attempt_count) },
      {
        sent_at: null,
        account_id: recipient.accountId,
        message_text: deliverySummary,
        idempotency_key: idempotencyKey,
        status: "queued",
        attempt_count: (asNumber(existing?.attempt_count) ?? 1) + 1,
        last_error: null,
        created_by: actor,
      },
    );
    if (!claimed.length) throw new Error("Document recipient busy");
  } else {
    try {
      const inserted = await insertRows("lead_file_deliveries", {
        client_id: lead.client.id,
        lead_id: lead.id,
        file_id: file.id,
        share_id: file.share.id,
        provider: "leeloo",
        account_id: recipient.accountId,
        message_text: deliverySummary,
        idempotency_key: idempotencyKey,
        status: "queued",
        created_by: actor,
      });
      deliveryId = asString(inserted[0]?.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";

      if (!message.includes("duplicate key")) {
        throw error;
      }

      const duplicateRows = await selectRows(
        "lead_file_deliveries",
        new URLSearchParams({
          select: "id,status",
          share_id: `eq.${file.share.id}`,
          limit: "1",
        }),
      );
      return {
        status: asString(duplicateRows[0]?.status) ?? "queued",
        duplicate: true,
      };
    }
  }

  if (!deliveryId) {
    throw new Error("Delivery insert failed");
  }

  const outgoingMessage = prepareLeelooMessageText(deliverySummary, recipient.channelType);

  try {
    if (textOnly) {
      if (isEmailChannel) {
        const person = await getLeelooPersonByAccountId(recipient.accountId);
        if (person.id !== recipient.personId ||
            (person.email && person.email.trim().toLowerCase() !== recipient.address?.toLowerCase())) {
          throw new Error("Document recipient changed");
        }
      }
      await sendLeelooMessage(recipient.accountId, outgoingMessage);
    } else if (isEmailChannel) {
      if (cleanMessage.length > 255) {
        throw new Error("Email manager note must be 255 characters or fewer");
      }

      const proposalExpires = new Intl.DateTimeFormat("uk-UA", {
        timeZone: kyivTimeZone,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(file.share.expiresAt));
      const defaultNote = `Надсилаємо ${clientDocumentLabel(file.fileCategory)} TimberX.`;
      const templateId =
        file.fileCategory === "proposal"
          ? timberxProposalTemplateId
          : timberxDocumentTemplateId;

      await updateLeelooPersonCustomFields(
        recipient.personId,
        [
          { type: "KEYWORD", name: "tx_proposal_subject", value: cleanEmailSubject },
          {
            type: "KEYWORD",
            name: "tx_proposal_note",
            value: cleanMessage || defaultNote,
          },
          { type: "KEYWORD", name: "tx_proposal_url", value: file.share.publicUrl },
          { type: "KEYWORD", name: "tx_proposal_expires", value: proposalExpires },
        ],
        { accountId: recipient.accountId, email: recipient.address ?? "" },
      );
      await sendLeelooTemplate(recipient.accountId, templateId);
    } else {
      const sentAfter = new Date(Date.now() - 5_000);
      await sendLeelooMessage(recipient.accountId, outgoingMessage);
      const linkWasPreserved = await waitForLeelooMessagePath(
        recipient.accountId,
        secureDocumentPath,
        sentAfter,
      );

      if (!linkWasPreserved) {
        throw new Error("Leeloo accepted the message but removed the secure link");
      }
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message.slice(0, 1000) : "Unknown error";

    await updateRows(
      "lead_file_deliveries",
      { id: deliveryId },
      { status: "failed", last_error: errorMessage },
    );
    await insertAdminEvent({
      lead,
      eventType: "file_delivery_failed",
      metadata: {
        file_id: file.id,
        file_name: file.fileName,
        share_id: file.share.id,
        provider: "leeloo",
        recipient: recipient.label,
        account_id: recipient.accountId,
        previous_delivery: previousDelivery,
        text_only: textOnly,
        message_text: outgoingMessage,
        actor,
      },
    });
    throw error;
  }

  const sentAt = new Date().toISOString();
  await updateRows(
    "lead_file_deliveries",
    { id: deliveryId },
    {
      status: "sent",
      message_text: outgoingMessage,
      sent_at: sentAt,
      last_error: null,
    },
  );
  await insertAdminEvent({
    lead,
    eventType: "file_sent_via_leeloo",
    metadata: {
      file_id: file.id,
      file_name: file.fileName,
      file_category: file.fileCategory,
      share_id: file.share.id,
      provider: "leeloo",
      account_id: recipient.accountId,
      recipient: recipient.label,
      address: isEmailChannel ? recipient.address?.toLowerCase() : null,
      previous_delivery: previousDelivery,
      text_only: textOnly,
      message_text: outgoingMessage,
      actor,
    },
  });

  if (!textOnly && file.fileCategory === "proposal") {
    await transitionAdminLeadStatus({
      lead,
      nextStatus: "proposal_sent",
      allowedCurrentStatuses: new Set(["new", "in_progress", "qualified", "no_response"]),
      actorName,
      reason: "proposal_sent_via_leeloo",
    });
  }

  return { status: "sent", duplicate: false };
}
