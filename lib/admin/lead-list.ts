import "server-only";
import { selectSupabaseRows as select } from "@/lib/lead-system/supabase-rest";
import { activeContactFilters } from "./contact-visibility";
import { canMarkChat } from "./pilot-chat";
import { getProductDirectionLabel } from "@/lib/product-catalog";
type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
async function pages(
  table: string,
  fields: string,
  filters: Record<string, string>,
  order = "id.asc",
) {
  const rows: Row[] = [];
  for (;;) {
    const part = await select({
      table,
      select: fields,
      order,
      rawFilters: { ...filters, offset: String(rows.length) },
      limit: 250,
    });
    rows.push(...part);
    if (part.length < 250) return rows;
  }
}
function group(rows: Row[], key: string) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const id = str(row[key]);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  return (id: string) => groups.get(id) ?? [];
}
const ids = (values: string[]) => "in.(" + [...new Set(values)].join(",") + ")";
async function batch(leads: Row[]) {
  const clients = ids(leads.map((l) => str(l.client_id))),
    leadIds = ids(leads.map((l) => str(l.id)));
  const [contacts, work, accounts, messages] = await Promise.all([
    pages(
      "client_contacts",
      "client_id,contact_type,contact_value,is_primary",
      { client_id: clients, ...activeContactFilters() },
      "is_primary.desc,id.asc",
    ),
    pages(
      "lead_work_history",
      "id,lead_id,task_id,kind,title,owner_name,due_at,note_id",
      { lead_id: leadIds },
      "created_at.desc,id.desc",
    ),
    pages(
      "leeloo_communication_channels",
      "client_id,account_id,last_seen_at",
      { client_id: clients },
    ),
    pages(
      "leeloo_chat_messages",
      "client_id,account_id,message_created_at,is_read,direction" +
        (canMarkChat() ? ",crm_read_at" : ""),
      {
        client_id: clients,
        direction: "eq.incoming",
        is_read: "not.is.true",
        ...(canMarkChat() ? { crm_read_at: "is.null" } : {}),
      },
    ),
  ]);
  const tasksByLead = group(work, "lead_id"),
    byClient = group(contacts, "client_id");
  const pins = leads
    .map((l) => tasksByLead(str(l.id)).find((w) => !w.task_id))
    .filter((p) => p?.note_id);
  const notes = pins.length
    ? await pages("lead_events", "id,lead_id,metadata", {
        lead_id: leadIds,
        id: ids(pins.map((p) => str(p?.note_id))),
        event_type: "eq.manager_note",
      })
    : [];
  const seen = new Map(
    accounts.map((a) => [a.account_id, Date.parse(str(a.last_seen_at)) || 0]),
  );
  const unread = new Map<string, number>();
  for (const m of messages) {
    const key = str(m.client_id);
    if (
      m.direction === "incoming" &&
      !m.crm_read_at &&
      m.is_read !== true &&
      Date.parse(str(m.message_created_at)) > (seen.get(m.account_id) ?? 0)
    )
      unread.set(key, (unread.get(key) ?? 0) + 1);
  }
  return leads.map((l) => {
    const c = l.clients as Row,
      clientId = str(l.client_id),
      history = tasksByLead(str(l.id));
    const pin = history.find((w) => !w.task_id);
    const note = notes.find((n) => n.lead_id === l.id && n.id === pin?.note_id)
      ?.metadata as Row | undefined;
    const used = new Set();
    const tasks = history
      .flatMap((w) => {
        if (!w.task_id || used.has(w.task_id)) return [];
        used.add(w.task_id);
        return w.kind === "finish"
          ? []
          : [
              {
                id: str(w.task_id),
                version: str(w.id),
                title: str(w.title),
                owner: str(w.owner_name),
                due: Date.parse(str(w.due_at)),
              },
            ];
      })
      .sort((a, b) => a.due - b.due);
    const won = l.status === "won",
      amount = won ? l.won_amount : l.proposal_amount;
    const contact = (kind: string) =>
      byClient(clientId)
        .filter((x) => x.contact_type === kind)
        .map((x) => str(x.contact_value))
        .filter(Boolean);
    return {
      code: str(l.public_id),
      clientId,
      version: str(l.updated_at),
      created: Date.parse(str(l.created_at)),
      owner: str(l.assigned_to),
      name: str(c.company) || str(c.name) || "Без імені",
      person: str(c.name),
      project:
        str(l.project_title) ||
        getProductDirectionLabel(l.product_interest, "Проєкт не вказано"),
      city: str(l.location),
      stage: str(l.status),
      priority: str(l.priority),
      phone: contact("phone"),
      email: contact("email"),
      amount: amount == null ? null : Number(amount),
      currency: str(won ? l.won_currency : l.proposal_currency),
      tasks,
      pinVersion: str(pin?.id),
      pin: str(note?.body || note?.message_text || note?.text || note?.note),
      unread: unread.get(clientId) ?? 0,
    };
  });
}
async function listRows() {
  const leads = await pages(
    "leads",
    "id,public_id,client_id,updated_at,created_at,status,priority,assigned_to,project_title,product_interest,location,proposal_amount,proposal_currency,won_amount,won_currency,clients!inner(name,company)",
    { archived_at: "is.null" },
    "created_at.desc,id.asc",
  );
  const result: Awaited<ReturnType<typeof batch>> = [];
  for (let i = 0; i < leads.length; i += 75)
    result.push(...(await batch(leads.slice(i, i + 75))));
  return result;
}
export type ListLead = Awaited<ReturnType<typeof listRows>>[number];

export async function listSnapshot() {
  return { items: await listRows(), initialTime: Date.now() };
}
