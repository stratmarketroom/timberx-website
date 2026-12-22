import "server-only";
import { buildLeelooChatUrl } from "@/lib/integrations/leeloo";
import {
  isChatChannel,
  uniqueMessages,
  failed as chatFailed,
  refused,
} from "./chat-model";
import { chatEnabled, messagesEnabled } from "./message-access";
import { contactSnapshot, contactsEnabled } from "./contact-preview";
import { workEnabled, workSummary } from "./lead-work";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { getProductDirectionLabel } from "@/lib/product-catalog";
import {
  contactTitle,
  primaryConflicts,
  protectedFiles,
  bundleMembers,
} from "./working-card";
import { kyivTimeZone } from "./kyiv-time";

type Row = Record<string, unknown>;
type Query = Parameters<typeof selectSupabaseRows>[0];
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const amount = (value: unknown) =>
  value != null && value !== "" && Number.isFinite(Number(value))
    ? Number(value)
    : null;
const date = new Intl.DateTimeFormat("uk-UA", {
  timeZone: kyivTimeZone,
  dateStyle: "short",
  timeStyle: "short",
});
function when(value: unknown) {
  const ms = Date.parse(text(value));
  return Number.isFinite(ms) ? date.format(ms) : "Час невідомий";
}
function metadata(row?: Row): Row {
  return row?.metadata && typeof row.metadata === "object"
    ? (row.metadata as Row)
    : {};
}
function displayText(value: unknown) {
  return text(value).replace(
    /(?:https?:\/\/[^\s/]+)?\/(?:files|documents|d)\/[\w-]{16,}[^\s]*/gi,
    "[посилання на документи]",
  );
}
const channels: Record<string, string> = {
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  viber: "Viber",
  email: "Email",
  phone: "Телефон",
  site: "Сайт",
  admin: "Вручну",
  facebook: "Facebook",
  instagram: "Instagram",
};
const channel = (value: unknown) =>
  channels[text(value).toLowerCase()] ?? (text(value) || "Канал не вказано");

// Read every page in stable order, including archived projects. Never use the
// classic detail loader here: it also resolves recipients and signs file URLs.
async function all(query: Query) {
  const rows: Row[] = [];
  const limit = 250;
  for (;;) {
    const page = await selectSupabaseRows({
      ...query,
      order: query.order ?? "id.asc",
      limit,
      rawFilters: { ...query.rawFilters, offset: String(rows.length) },
    });
    rows.push(...page);
    if (page.length < limit) return rows;
  }
}

const eventLabels: Record<string, string> = {
  quiz_submitted: "Отримано анкету",
  manual_lead_created: "Створено вручну",
  lead_updated: "Зміни заявки",
  client_updated: "Зміни клієнта",
  lead_archived: "Архівація",
  lead_restored: "Відновлення з архіву",
  contact_added: "Додано контакт",
  document_bundle: "Створено комплект",
  document_bundle_revoked: "Відкликано комплект",
  file_uploaded: "Додано файл",
  file_deleted: "Видалено файл",
  file_share_created: "Створено посилання",
  file_share_revoked: "Відкликано посилання",
  leeloo_deal_synced: "Синхронізація угоди",
};
const kinds: Record<string, string> = {
  manager_note: "Нотатки",
  call: "Дзвінки",
  phone_call: "Дзвінки",
  business_letter_sent: "Листи",
  file_sent_via_leeloo: "Листи",
  file_delivery_failed: "Листи",
  sendgrid_bounce: "Листи",
  sendgrid_dropped: "Листи",
};
type Activity = {
  noteId?: string;
  kind: string;
  title: string;
  context: string;
  body: string;
  time: string;
  status: string;
  failed: boolean;
  channel: string;
};

function activity(row: Row, code: string): Activity | null {
  const type = text(row.event_type),
    m = metadata(row);
  let kind = kinds[type];
  if (!kind) return null;
  const delivery =
    type === "file_sent_via_leeloo" || type === "file_delivery_failed";
  if (delivery && !m.address) kind = "Повідомлення";
  const failed =
    type === "file_delivery_failed" || type.startsWith("sendgrid_");
  const status =
    type === "file_delivery_failed"
      ? "Помилка передачі"
      : failed
        ? "Не доставлено"
        : delivery || type === "business_letter_sent"
          ? "Передано в Leeloo"
          : "";
  const title =
    text(m.subject) ||
    text(m.file_name) ||
    ({ Нотатки: "Нотатка", Дзвінки: "Дзвінок", Листи: "Лист" }[kind] ??
      "Повідомлення");
  return {
    noteId: type === "manager_note" ? text(row.id) : undefined,
    kind,
    title,
    context: [code, text(m.actor), text(m.address) || text(m.recipient)]
      .filter(Boolean)
      .join(" · "),
    body: displayText(m.body || m.message_text || m.text || m.note),
    time: text(row.created_at),
    status: m.demo === true ? text(m.result) : status,
    failed,
    channel: m.demo === true ? text(m.channel) : "",
  };
}

export async function getLeadPreview(publicId: string) {
  const demo = messagesEnabled();
  const chat = chatEnabled();
  const [lead] = await selectSupabaseRows({
    table: "leads",
    filters: { public_id: publicId },
    limit: 1,
    select:
      "id,public_id,client_id,project_title,product_interest,product_interest_other,project_type,scale,location,timeline,status,priority,assigned_to,archived_at,archive_reason,archive_note,source_page,source_cta,initial_channel,created_at,updated_at,proposal_amount,proposal_currency,won_amount,won_currency,special_terms_value,special_terms_unit",
  });
  if (!lead) return null;
  const id = text(lead.id),
    clientId = text(lead.client_id);
  if (!id || !clientId || text(lead.public_id) !== publicId)
    throw Error("Incomplete lead reference");
  const client = { client_id: clientId };
  const [
    customers,
    projects,
    contacts,
    events,
    messages,
    accounts,
    files,
    shares,
    bundles,
  ] = await Promise.all([
    selectSupabaseRows({
      table: "clients",
      filters: { id: clientId },
      limit: 1,
      select:
        "name,company,client_type,client_type_other,relationship_status,relationship_status_other",
    }),
    all({
      table: "leads",
      filters: client,
      select: "id,public_id,project_title,product_interest,status,archived_at",
      order: "created_at.desc,id.asc",
    }),
    contactsEnabled()
      ? Promise.resolve([])
      : all({
          table: "client_contacts",
          filters: client,
          select: "id,contact_type,contact_value,label,is_primary",
          order: "is_primary.desc,id.asc",
        }),
    all({
      table: "lead_events",
      filters: { lead_id: id },
      select: "id,event_type,created_at,metadata",
      order: "created_at.desc,id.asc",
    }),
    all({
      table: "leeloo_chat_messages",
      filters: client,
      select:
        "lead_id,account_id,direction,text,message_type,message_created_at" +
        (chat ? ",external_message_id,author,status,unread" : ""),
      order: "message_created_at.desc,id.asc",
    }),
    all({
      table: "leeloo_communication_channels",
      filters: client,
      select:
        "account_id,channel_type,display_name" + (chat ? ",person_id" : ""),
    }),
    all({
      table: "lead_files",
      filters: client,
      rawFilters: { or: "(lead_id.eq." + id + ",lead_id.is.null)" },
      select:
        "id,lead_id,file_name,file_category,file_size,created_at" +
        (demo ? ",version,uploaded" : ""),
      order: "created_at.desc,id.asc",
    }),
    all({
      table: "lead_file_shares",
      filters: client,
      select: "file_id,expires_at,revoked_at",
    }),
    all({
      table: "lead_events",
      filters: client,
      rawFilters: {
        event_type: "in.(document_bundle,document_bundle_revoked)",
      },
      select: "lead_id,event_type,created_at,metadata",
      order: "created_at.desc,id.asc",
    }),
  ]);
  const customer = customers[0];
  if (!customer || !projects.some((x) => x.id === id))
    throw Error("Incomplete client context");
  const codes = new Map(projects.map((x) => [x.id, text(x.public_id)]));
  const types = new Map(
    accounts.map((x) => [x.account_id, channel(x.channel_type)]),
  );
  const items = events
    .map((row) => activity(row, publicId))
    .filter((v): v is Activity => !!v);
  const thread = chat
    ? uniqueMessages(
        messages.map(
          (m) =>
            ({
              ...m,
              account_id: text(m.account_id),
              external_message_id: text(m.external_message_id),
              lead_id: text(m.lead_id),
            }) as Row & {
              account_id: string;
              external_message_id: string;
              lead_id: string;
            },
        ),
      )
    : [];
  const chatAccounts = chat
    ? accounts
        .filter(
          (a) => isChatChannel(text(a.channel_type)) && text(a.account_id),
        )
        .map((a) => ({
          id: text(a.account_id),
          channel: channel(a.channel_type),
          recipient: text(a.display_name) || "Без підпису",
          fallback: text(a.person_id)
            ? buildLeelooChatUrl({
                personId: text(a.person_id),
                accountId: text(a.account_id),
              })
            : "",
        }))
    : [];
  for (const msg of chat ? thread : messages) {
    const provider = types.get(msg.account_id) ?? "Канал невідомий";
    items.push({
      kind: "Чат",
      title:
        msg.direction === "incoming"
          ? "Вхідне повідомлення"
          : "Вихідне повідомлення",
      context: [
        codes.get(msg.lead_id) ?? "Без прив’язки до заявки",
        text(msg.author),
      ]
        .filter(Boolean)
        .join(" · "),
      channel: provider,
      body: displayText(msg.text) || text(msg.message_type) || "Без тексту",
      time: text(msg.message_created_at),
      status: text(msg.status),
      failed: [chatFailed, refused].includes(text(msg.status)),
    });
  }
  items.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  const last = items.find((x) => x.kind !== "Нотатки" && !x.failed);
  const original = metadata(
    events.findLast(
      (e) =>
        e.event_type === "quiz_submitted" ||
        e.event_type === "manual_lead_created",
    ),
  );
  const directory = await contactSnapshot(publicId);
  const people = directory
    ? directory.contacts
        .filter((c) => !c.hidden)
        .map((c) => ({
          id: c.id,
          type: c.type,
          value: c.value,
          label: contactTitle(text(c.label)),
          isPrimary: c.primary,
        }))
    : contacts.map((c) => ({
        id: text(c.id),
        type: text(c.contact_type),
        value: text(c.contact_value),
        label: contactTitle(text(c.label)),
        isPrimary: c.is_primary === true,
      }));
  const conflicts = primaryConflicts(people);
  const preferred =
    people.find(
      (c) => c.isPrimary && !conflicts.has(c.type) && c.type === "email",
    ) ?? people.find((c) => c.isPrimary && !conflicts.has(c.type));
  const protection = protectedFiles(shares, bundles);
  const fileIds = new Set(files.map((x) => x.id));
  const direction = getProductDirectionLabel(lead.product_interest, "");
  return {
    work: workEnabled()
      ? await workSummary(
          await all({
            table: "lead_work_history",
            filters: { lead_id: id },
            order: "created_at.desc,id.desc",
          }),
        )
      : null,
    chat: chat
      ? {
          accounts: chatAccounts,
          entries: thread
            .map((m) => ({
              id: m.external_message_id,
              account: m.account_id,
              project: codes.get(m.lead_id) || "",
              incoming: m.direction === "incoming",
              author: text(m.author) || "Клієнт",
              time: when(m.message_created_at),
              body: displayText(m.text) || text(m.message_type) || "Без тексту",
              status: text(m.status),
              unread: m.unread === true,
            }))
            .reverse(),
        }
      : null,
    dispatch: demo
      ? accounts.flatMap((a) => {
          const email = text(a.channel_type).toLowerCase() === "email";
          const address = text(a.display_name);
          const contact = directory?.contacts.find(
            (c) => c.type === "email" && !c.hidden && c.value === address,
          );
          if (email && !contact) return [];
          return [
            {
              id: email ? contact!.id : "channel-" + text(a.account_id),
              email,
              label: channel(a.channel_type) + " · " + address,
            },
          ];
        })
      : null,
    code: publicId,
    title: text(lead.project_title) || direction || "Проєкт без назви",
    direction,
    owner: lead.assigned_to ? "Призначено · ім’я недоступне" : "Не призначено",
    status: text(lead.status),
    priority: text(lead.priority),
    archived: !!lead.archived_at,
    archive: [text(lead.archive_reason), text(lead.archive_note)]
      .filter(Boolean)
      .join(" · "),
    created: when(lead.created_at),
    updated: when(lead.updated_at),
    last: last ? when(last.time) : "",
    source: channel(lead.initial_channel),
    sourcePage: text(lead.source_page).split(/[?#]/)[0],
    cta: text(lead.source_cta),
    location: text(lead.location),
    projectType: text(lead.project_type),
    scale: text(lead.scale),
    timeline: text(lead.timeline),
    original: [
      text(original.project_title),
      text(original.product_interest),
      text(original.project_type),
      text(original.audience_type),
      displayText(original.note),
    ].filter(Boolean),
    proposal: amount(lead.proposal_amount),
    proposalCurrency: text(lead.proposal_currency),
    won: amount(lead.won_amount),
    wonCurrency: text(lead.won_currency),
    terms: amount(lead.special_terms_value),
    termsUnit: text(lead.special_terms_unit),
    name: text(customer.name) || text(customer.company) || "Клієнт без імені",
    company: text(customer.company),
    segment:
      customer.client_type === "other"
        ? text(customer.client_type_other)
        : text(customer.client_type),
    relationship:
      customer.relationship_status === "other"
        ? text(customer.relationship_status_other)
        : text(customer.relationship_status),
    preferred:
      preferred?.value ??
      (conflicts.size
        ? "Конфлікт основних контактів"
        : "Основний контакт не визначено"),
    directory: directory
      ? {
          ...directory,
          contacts: directory.contacts.map((c) => ({
            ...c,
            label: contactTitle(text(c.label)),
          })),
        }
      : null,
    contacts: people.map((c) => ({
      type: channel(c.type),
      label: c.label,
      value: c.value,
      primary: c.isPrimary,
      conflict: conflicts.has(c.type),
    })),
    accounts: accounts
      .filter(
        (a) =>
          !demo ||
          text(a.channel_type).toLowerCase() !== "email" ||
          directory?.contacts.some(
            (c) =>
              !c.hidden && c.type === "email" && c.value === a.display_name,
          ),
      )
      .map((a) => ({
        type: channel(a.channel_type),
        name: text(a.display_name),
      })),
    projects: projects.map((x) => ({
      code: text(x.public_id),
      title:
        text(x.project_title) ||
        getProductDirectionLabel(x.product_interest, "Проєкт без назви"),
      status: text(x.status),
      archived: !!x.archived_at,
    })),
    activity: items.map((x) => ({ ...x, time: when(x.time) })),
    log: [
      ...(directory?.log || []).map((r) => ({
        label:
          {
            primary: "Змінено основний контакт",
            hide: "Вилучено контакт",
            restore: "Відновлено контакт",
          }[r.action] +
          " · " +
          r.actor,
        time: when(r.created_at),
      })),
      ...events
        .filter((e) => !kinds[text(e.event_type)])
        .map((e) => ({
          label: eventLabels[text(e.event_type)] ?? text(e.event_type),
          time: when(e.created_at),
        })),
    ],
    files: files.map((f) => ({
      id: text(f.id),
      version: Number(f.version) || 1,
      uploaded: demo && f.uploaded === true,
      name: text(f.file_name),
      category: text(f.file_category),
      size: amount(f.file_size),
      shared: !f.lead_id,
      date: when(f.created_at),
      protected: !!protection[text(f.id)],
    })),
    bundles: bundles
      .filter((b) => b.lead_id === id)
      .map((b) => {
        const members = bundleMembers(metadata(b));
        return {
          time: when(b.created_at),
          revoked: b.event_type === "document_bundle_revoked",
          names: members.map((f) => f.name),
          until: when(metadata(b).expiresAt),
          active:
            b.event_type === "document_bundle" &&
            Date.parse(text(metadata(b).expiresAt)) > Date.now(),
          recipients:
            demo && Array.isArray(metadata(b).recipients)
              ? (metadata(b).recipients as unknown[]).map(text)
              : [],
          total: members.length,
          missing: members.filter((f) => !fileIds.has(f.id)).map((f) => f.name),
        };
      }),
  };
}
export type LeadPreview = NonNullable<
  Awaited<ReturnType<typeof getLeadPreview>>
>;
