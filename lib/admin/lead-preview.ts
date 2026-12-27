import "server-only";
import { contactDetails, contactTitleByCta } from "@/lib/admin/product-contact";

import {
  pilotMailEnabled,
  pilotDeliveryEnabled,
  pilotFileWritesEnabled,
  pilotDestinations,
  targets,
} from "./pilot-message";
import { getAdminLeadDetails } from "./leads";
import { pilotChatEnabled, canMarkChat, canSyncChat } from "./pilot-chat";
import { cardIsDefault, crmOwners, canViewCardPilot, getAdminActorName } from "./auth";
import {
  buildLeelooChatUrl,
  isLeelooEmailChannel,
} from "@/lib/integrations/leeloo";
import {
  isChatChannel,
  chatKey,
  uniqueMessages,
  failed as chatFailed,
  refused,
} from "./chat-model";
import { chatEnabled, messagesEnabled } from "./message-access";
import { activeContactFilters, visibleEmail } from "./contact-visibility";
import { contactSnapshot } from "./contact-preview";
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
  /^(?:sendgrid|mandrill|e-?mail)$/i.test(text(value))
    ? "Email"
    : channels[text(value).toLowerCase()] ?? (text(value) || "Канал не вказано");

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
  chat_assigned: "Повідомлення прив’язано до заявки",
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
  leeloo_chat_linked: "Прив’язано чат Leeloo",
  leeloo_deal_synced: "Синхронізація угоди",
};
const kinds: Record<string, string> = {
  general_contact_confirmed: "Звернення",
  modular_contact_confirmed: "Звернення",
  glulam_contact_confirmed: "Звернення",
  truss_contact_confirmed: "Звернення",
  frame_contact_confirmed: "Звернення",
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
  frameRepeat?: string;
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
  const productContact = type === "general_contact_confirmed" || type === "truss_contact_confirmed" || type === "frame_contact_confirmed" || type === "glulam_contact_confirmed" || type === "modular_contact_confirmed";
  const title = (productContact && contactTitleByCta(row.source_cta)) ||
    text(m.subject) ||
    text(m.file_name) ||
    ({ Нотатки: "Нотатка", Дзвінки: "Дзвінок", Листи: "Лист" }[kind] ??
      "Повідомлення");
  return {
    frameRepeat: productContact && m.routing === "repeat" ? text(row.id) : undefined,
    noteId: type === "manager_note" ? text(row.id) : undefined,
    kind,
    title,
    context: [code, text(m.actor), text(m.address) || text(m.recipient)]
      .filter(Boolean)
      .join(" · "),
    body: productContact ? contactDetails(m) : displayText(m.body || m.message_text || m.text || m.note),
    time: text(row.created_at),
    status:
      m.outcome === "unknown"
        ? "Статус невідомий · перевірте перед повтором"
        : m.demo === true
          ? text(m.result)
          : status,
    failed,
    channel: productContact ? channel(row.channel) : kind === "Листи" ? "Email" : m.demo === true ? channel(m.channel) : "",
  };
}

export async function getLeadPreview(publicId: string) {
  const demo = messagesEnabled();
  const readOnly = (await canViewCardPilot()) && !(await workEnabled()) &&
    !(await pilotMailEnabled()) && !(await pilotChatEnabled()) && !process.env.TIMBERX_CRM_PILOT_CONTACTS;
  const pilotChat = readOnly || await pilotChatEnabled();
  const chat = pilotChat || chatEnabled();
  const mark = pilotChat && canMarkChat();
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
  let directory = await contactSnapshot(publicId);
  const mailLead =
    directory && !lead.archived_at && (await pilotMailEnabled())
      ? await getAdminLeadDetails(publicId)
      : null;
  if (
    mailLead &&
    (mailLead.id !== id ||
      mailLead.client.id !== clientId ||
      mailLead.isArchived)
  )
    throw Error("Changed lead");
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
    mailEvents,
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
    directory
      ? Promise.resolve([])
      : all({
          table: "client_contacts",
          rawFilters: activeContactFilters(),
          filters: client,
          select: "id,contact_type,contact_value,label,is_primary",
          order: "is_primary.desc,id.asc",
        }),
    all({
      table: "lead_events",
      filters: { lead_id: id },
      select: "id,event_type,created_at,metadata,channel,source_cta",
      order: "created_at.desc,id.asc",
    }),
    all({
      table: "leeloo_chat_messages",
      filters: client,
      select:
        "lead_id,account_id,direction,text,message_type,message_created_at" +
        (pilotChat
          ? ",external_message_id,is_read" + (mark ? ",crm_read_at" : "")
          : chat
            ? ",external_message_id,author,status,unread"
            : ""),
      order: "message_created_at.desc,id.asc",
    }),
    all({
      table: "leeloo_communication_channels",
      filters: client,
      select:
        "account_id,channel_type,display_name" +
        (pilotChat ? ",person_id,last_seen_at" : chat ? ",person_id" : ""),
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
      select: "id,lead_id,event_type,created_at,metadata",
      order: "created_at.desc,id.asc",
    }),
    chat
      ? all({
          table: "lead_events",
          filters: client,
          rawFilters: {
            event_type:
              "in.(business_letter_sent,file_sent_via_leeloo,file_delivery_failed,sendgrid_bounce,sendgrid_dropped)",
          },
          select: "id,lead_id,event_type,created_at,metadata",
          order: "created_at.desc,id.asc",
        })
      : Promise.resolve([]),
  ]);
  const customer = customers[0];
  if (!customer || !projects.some((x) => x.id === id))
    throw Error("Incomplete client context");
  if (readOnly) {
    directory = {
      version: null, draft: [], log: [],
      contacts: contacts.map(c => ({
        id: text(c.id), type: text(c.contact_type), value: text(c.contact_value),
        primary: c.is_primary === true, label: text(c.label), hidden: false,
      })),
    };
  }
  const codes = new Map(projects.map((x) => [x.id, text(x.public_id)]));
  const routes = mailLead && directory ? targets(mailLead, directory) : [];
  const byAccount = new Map(routes.map((t) => [t.route.accountId, t]));
  const ownerChannel = (x: Row) =>
    isLeelooEmailChannel(text(x.channel_type)) ||
    text(x.channel_type).toLowerCase() === "e-mail"
      ? "Email"
      : channel(x.channel_type);
  const types = new Map(accounts.map((x) => [x.account_id, ownerChannel(x)]));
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
  const echoes = new Map<string, Row>();
  for (const row of mailEvents) {
    const data = metadata(row);
    if (
      data.outcome === "accepted" &&
      text(data.account_id) &&
      text(data.external_message_id) &&
      codes.has(row.lead_id)
    )
      echoes.set(
        chatKey(text(data.account_id), text(data.external_message_id)),
        row,
      );
  }
  const mirrored = new Set<Row>();
  for (const msg of thread) {
    const row =
      msg.direction === "outgoing" &&
      echoes.get(chatKey(msg.account_id, msg.external_message_id));
    if (row && (!msg.lead_id || msg.lead_id === row.lead_id)) {
      msg.lead_id = text(row.lead_id);
      msg.author = metadata(row).actor;
      msg.status = "Передано в Leeloo";
      msg.subject = metadata(row).subject;
      mirrored.add(row);
    }
  }
  const chatAccounts = chat
    ? accounts
        .filter((a) => isChatChannel(ownerChannel(a)) && text(a.account_id))
        .map((a) => ({
          id: text(a.account_id),
          channel: ownerChannel(a),
          destination: readOnly ? "preview-" + text(a.account_id) : byAccount.get(text(a.account_id))?.id || "",
          recipient:
            (pilotChat
              ? byAccount
                  .get(text(a.account_id))
                  ?.label.split(" · ")
                  .slice(1)
                  .join(" · ")
              : undefined) ||
            text(a.display_name) ||
            "Без підпису",
          fallback:
            text(a.person_id) &&
            process.env.SUPABASE_SERVICE_ROLE_KEY !== "demo-no-api-key"
              ? buildLeelooChatUrl({
                  personId: text(a.person_id),
                  accountId: text(a.account_id),
                })
              : "",
        }))
    : [];
  for (const msg of chat ? thread : messages) {
    if (
      pilotChat &&
      msg.direction === "outgoing" &&
      msg.lead_id === id &&
      mirrored.has(
        echoes.get(
          chatKey(text(msg.account_id), text(msg.external_message_id)),
        )!,
      )
    )
      continue;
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
        e.event_type === "quiz_submitted" || e.event_type === "general_contact_confirmed" || e.event_type === "truss_contact_confirmed" || e.event_type === "frame_contact_confirmed" || e.event_type === "glulam_contact_confirmed" || e.event_type === "modular_contact_confirmed" ||
        e.event_type === "manual_lead_created",
    ),
  );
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
  // Resolve only the email field for this client's matching Leeloo account.
  const previewEmail = new Map<string,string>();
  if (readOnly) {
    await Promise.all(accounts.filter(a=>ownerChannel(a)==="Email").map(async a=>{
      const key=text(a.account_id), person=text(a.person_id);
      if (!key || !person) return;
      const [event]=await selectSupabaseRows({
        table:"integration_webhook_events",
        select:"address:payload->data->>email,person:payload->data->>person_id",
        filters:{...client,provider:"leeloo","payload->data->>account_id":key},
        rawFilters:{"payload->data->>email":"not.is.null"},order:"created_at.desc,id.desc",limit:1,
      });
      const address=text(event?.address).toLowerCase();
      if(text(event?.person)===person && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))previewEmail.set(key,address);
    }));
  }
  const mailAccounts = chat
    ? accounts.flatMap((a) => {
        const accountId = text(a.account_id);
        if (ownerChannel(a) !== "Email" || !accountId) return [];
        const route = byAccount.get(accountId);
        const recipient = readOnly ? previewEmail.get(accountId) : pilotChat
          ? text(route?.route.address).toLowerCase()
          : text(a.display_name);
        if (
          !recipient ||
          !readOnly && !directory?.contacts.some(
            (c) =>
              !c.hidden &&
              c.type === "email" &&
              c.value.trim().toLowerCase() === recipient.toLowerCase(),
          )
        )
          return [];
        return [
          {
            id: accountId,
            channel: "Email",
            recipient,
            fallback: "",
            destination: readOnly ? "preview-" + accountId : route?.id || "",
          },
        ];
      })
    : [];
  const seen = new Map(
    accounts.map((a) => [a.account_id, Date.parse(text(a.last_seen_at)) || 0]),
  );
  const messagesForChat = thread.map((m) => ({
    id: m.external_message_id,
    account: m.account_id,
    project: codes.get(m.lead_id) || "",
    incoming: m.direction === "incoming",
    author:
      text(m.author) || (m.direction === "incoming" ? "Клієнт" : "Leeloo"),
    channel: types.get(m.account_id) || "Канал невідомий",
    time: text(m.message_created_at),
    subject: displayText(m.subject),
    email: types.get(m.account_id) === "Email",
    body: displayText(m.text) || text(m.message_type) || "Без тексту",
    status: text(m.status),
    unread: pilotChat
      ? m.direction === "incoming" &&
        m.is_read !== true &&
        !m.crm_read_at &&
        Date.parse(text(m.message_created_at)) > (seen.get(m.account_id) || 0)
      : m.unread === true,
  }));
  const letters = mailEvents.flatMap((row, index) => {
    const data = metadata(row);
    const address = text(data.address).replace(/^Email · /i, "");
    if (mirrored.has(row)) return [];
    const accountId = text(data.account_id);
    const account = mailAccounts.find(
      (a) =>
        a.recipient.toLowerCase() === address.toLowerCase() &&
        (!accountId || accountId === a.id),
    );
    const messenger =
      pilotChat && !address && accountId && types.get(accountId) !== "Email";
    const project = codes.get(row.lead_id);
    if (!project || (!address && !messenger)) return [];
    const event = activity(row, project);
    if (!event || (!messenger && event.kind !== "Листи")) return [];
    return [
      {
        id: "letter-" + String(row.id ?? index),
        account: messenger ? accountId : account?.id || "",
        channel: messenger
          ? types.get(accountId) || channel(data.channel)
          : "Email",
        project,
        incoming: false,
        author: text(data.actor) || "Менеджер",
        subject: messenger ? "" : displayText(event.title),
        email: !messenger,
        time: event.time,
        body: event.body,
        status: event.status,
        unread: false,
      },
    ];
  });
  const protection = protectedFiles(shares, bundles);
  const fileIds = new Set(files.map((x) => x.id));
  const direction = getProductDirectionLabel(lead.product_interest, "");
  const editable = cardIsDefault() && !readOnly && await canViewCardPilot();
  const owners = editable ? crmOwners() : [];
  const ownerId = text(lead.assigned_to);
  return {
    readOnly,
    work: readOnly ? await workSummary([]) : (await workEnabled())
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
          pilot: pilotChat,
          actor: await getAdminActorName(),
          canMark: !pilotChat || mark,
          canSync: pilotChat && canSyncChat(),
          accounts: [...mailAccounts, ...chatAccounts],
          entries: [...messagesForChat, ...letters]
            .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
            .map((m) => ({ ...m, time: when(m.time) })),
        }
      : null,
    pilotMail: readOnly || !!mailLead,
    canEditFiles: demo || (!!mailLead && pilotFileWritesEnabled()),
    canSend: !!mailLead && pilotDeliveryEnabled(),
    dispatch: readOnly ? [
      ...mailAccounts.map(a=>({id:a.destination,label:"Email · "+a.recipient,email:true})),
      ...chatAccounts.map(a=>({id:a.destination,label:a.channel+" · "+a.recipient,email:false}))
    ] : mailLead && directory
        ? pilotDestinations(mailLead, directory)
        : demo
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
    title: text(lead.project_title) ||
      (direction && direction !== "Інше" ? direction : "Заявка " + publicId),
    direction,
    edit: editable ? {
      listEnabled:process.env.TIMBERX_CRM_SIMPLE_LIST==="1",
      owners, ownerId, version: text(lead.updated_at), clientId,
      title: text(lead.project_title), product: text(lead.product_interest),
      productOther: text(lead.product_interest_other),
      name: text(customer.name), type: text(customer.client_type) || "unknown",
      typeOther: text(customer.client_type_other),
      relation: text(customer.relationship_status) || "regular",
      relationOther: text(customer.relationship_status_other),
    } : null,
    owner: owners.find(x=>x.id===ownerId)?.name || (lead.assigned_to ? "Менеджера призначено" : "Менеджера не призначено"),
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
    preferred: preferred && !(preferred.type === "telegram" && /^-?\d+$/.test(preferred.value))
      ? channel(preferred.type) + " · " + preferred.value
      : "Переглянути контакти",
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
    accounts: pilotChat
      ? [...mailAccounts, ...chatAccounts].map((a) => ({
          type: a.channel,
          name: a.recipient,
        }))
      : accounts
          .filter(
            (a) =>
              text(a.channel_type).toLowerCase() !== "email" ||
              (!demo && visibleEmail(text(a.display_name), people)) ||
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
        (text(x.product_interest) === "Інше"
          ? "Проєкт без назви"
          : getProductDirectionLabel(x.product_interest, "Проєкт без назви")),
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
      version:
        Number(f.version) ||
        1 +
          files.filter(
            (x) =>
              x.file_name === f.file_name &&
              x.file_category === f.file_category &&
              text(x.created_at) < text(f.created_at),
          ).length,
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
          id: text(b.id),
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
