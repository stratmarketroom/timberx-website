import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { LeadList } from "./lead-list";
import { listSnapshot } from "@/lib/admin/lead-list";
import { crmOwners } from "@/lib/admin/auth";
import { workEnabled } from "@/lib/admin/lead-work";
import { pilotChatEnabled } from "@/lib/admin/pilot-chat";
import { kyivTimeZone } from "@/lib/admin/kyiv-time";
import type { Metadata } from "next";
import Link from "next/link";
import { cardIsDefault, canViewCardPilot, getAdminActorName, getAdminRole, isAdminAuthenticated, isAdminConfigured } from "@/lib/admin/auth";
import { getAdminLeads, type AdminContact, type AdminLead } from "@/lib/admin/leads";
import { getProductDirectionLabel, productDirectionOptions } from "@/lib/product-catalog";
import { LeadsKanbanBoard } from "./kanban-board";
import { loginAdmin, logoutAdmin, setLeadArchivedAction, updateLeadStatusFromList } from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Заявки | TimberX Admin",
  alternates: {
    canonical: "/admin/leads",
  },
  robots: {
    index: false,
    follow: false,
  },
};

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const statusLabels: Record<string, string> = {
  new: "Нова",
  in_progress: "В роботі",
  qualified: "Кваліфікована",
  proposal_sent: "КП відправлено",
  won: "Виграна",
  lost: "Втрачена",
  no_response: "Без відповіді",
  spam: "Спам",
};

const priorityLabels: Record<string, string> = {
  hot: "Гаряча",
  warm: "Тепла",
  cold: "Холодна",
};

const channelLabels: Record<string, string> = {
  site: "Сайт",
  telegram: "Telegram",
  viber: "Viber",
  phone: "Телефон",
  email: "Email",
  whatsapp: "WhatsApp",
  admin: "Вручну",
};

const clientTypeLabels: Record<string, string> = {
  developer: "Девелопер",
  builder: "Забудовник",
  general_contractor: "Генпідрядник",
  community: "Громада",
  architect: "Архітектор",
  private_client: "Приватний клієнт",
  business: "Бізнес",
  other: "Інше",
  unknown: "Не визначено",
};

const relationshipStatusLabels: Record<string, string> = {
  regular: "Звичайний",
  returning: "Постійний",
  partner: "Партнер",
  dealer: "Дилер",
  vip: "VIP",
  other: "Інше",
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: kyivTimeZone,
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function labelFromMap(map: Record<string, string>, value: string | null | undefined) {
  if (!value) {
    return "Не вказано";
  }

  return map[value] ?? value;
}

function getContactHref(contact: AdminContact) {
  if (contact.type === "telegram") {
    const username =
      contact.value.startsWith("@") ? contact.value.slice(1) : contact.label?.match(/@([A-Za-z0-9_]+)/)?.[1];

    return username ? `https://t.me/${username}` : null;
  }

  if (contact.type === "phone" || contact.type === "viber" || contact.type === "whatsapp") {
    if (contact.type === "phone") {
      return `tel:${contact.value}`;
    }

    if (contact.type === "viber") {
      return `viber://chat?number=${encodeURIComponent(contact.value)}`;
    }

    return `https://wa.me/${contact.value.replace(/\D/g, "")}`;
  }

  if (contact.type === "email") {
    return `mailto:${contact.value}`;
  }

  return null;
}

function contactActionLabel(contact: AdminContact) {
  switch (contact.type) {
    case "phone":
      return "Телефон";
    case "telegram":
      return "Telegram";
    case "email":
      return "Email";
    case "viber":
      return "Viber";
    case "whatsapp":
      return "WhatsApp";
    default:
      return contact.type;
  }
}

function getPrimaryContact(contacts: AdminContact[]) {
  return contacts.find((contact) => contact.isPrimary) ?? contacts[0] ?? null;
}

function createReturnTo({
  status,
  priority,
  channel,
  direction,
  clientType,
  relationshipStatus,
  q,
  view,
  archive,
}: {
  status?: string;
  priority?: string;
  channel?: string;
  direction?: string;
  clientType?: string;
  relationshipStatus?: string;
  q?: string;
  view?: string;
  archive?: "active" | "archived";
}) {
  const params = new URLSearchParams();

  if (status) {
    params.set("status", status);
  }

  if (priority) {
    params.set("priority", priority);
  }

  if (channel) {
    params.set("channel", channel);
  }

  if (direction) {
    params.set("direction", direction);
  }

  if (clientType) {
    params.set("clientType", clientType);
  }

  if (relationshipStatus) {
    params.set("relationshipStatus", relationshipStatus);
  }

  if (q) {
    params.set("q", q);
  }

  if (view === "kanban") {
    params.set("view", view);
  }

  if (archive === "archived") {
    params.set("archive", "archived");
  }

  const query = params.toString();

  return query ? `/admin/leads?${query}` : "/admin/leads";
}

function PriorityBadge({ priority }: { priority: string }) {
  const tone =
    priority === "hot"
      ? "bg-[#F2994A] text-[#25170B]"
      : priority === "cold"
        ? "border border-[#DDD3C5] bg-white text-[#817970]"
        : "border border-[#F2994A]/35 bg-[#FFF0DF] text-[#A95815]";

  return (
    <span className={`inline-flex min-h-9 items-center rounded-[8px] px-3 text-sm font-bold ${tone}`}>
      {labelFromMap(priorityLabels, priority)}
    </span>
  );
}

function ContactList({ contacts }: { contacts: AdminContact[] }) {
  if (!contacts.length) {
    return <span className="text-[#8A8176]">Контактів немає</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {contacts.slice(0, 4).map((contact) => {
        const href = getContactHref(contact);
        const label = contactActionLabel(contact);

        return href ? (
          <a
            key={contact.id}
            href={href}
            className="rounded-[7px] border border-[#E3DBD0] bg-[#FBFAF7] px-2.5 py-1.5 text-sm font-semibold text-[#4F4A45] transition hover:border-[#F2994A]/55 hover:text-[#A95815]"
            title={contact.value}
          >
            {label}
          </a>
        ) : (
          <span
            key={contact.id}
            className="rounded-[7px] border border-[#E3DBD0] bg-[#FBFAF7] px-2.5 py-1.5 text-sm font-semibold text-[#4F4A45]"
            title={contact.value}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
}

function StatusControl({ lead, returnTo }: { lead: AdminLead; returnTo: string }) {
  if (lead.isArchived) {
    return (
      <div className="grid gap-2">
        <div className="flex min-h-12 items-center rounded-[9px] border border-[#D8CFC2] bg-[#F4EFE8] px-3 text-base font-semibold text-[#5F5A54]">
          {labelFromMap(statusLabels, lead.status)}
        </div>
        <form action={setLeadArchivedAction}>
          <input type="hidden" name="publicId" value={lead.publicId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="archived" value="false" />
          <button
            type="submit"
            className="h-10 w-full rounded-[8px] border border-[#F2994A]/45 bg-[#FFF0DF] px-3 text-sm font-bold text-[#A95815] transition hover:bg-[#F2994A] hover:text-[#25170B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
          >
            Повернути в роботу
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <form key={`${lead.publicId}-${lead.status}`} action={updateLeadStatusFromList} className="grid gap-2">
        <input type="hidden" name="publicId" value={lead.publicId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <select
          name="status"
          defaultValue={lead.status}
          className="h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 text-base font-semibold text-[#25201A] outline-none transition focus:border-[#F2994A]/70"
        >
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-10 rounded-[8px] border border-[#F2994A]/45 bg-[#FFF0DF] px-3 text-sm font-bold text-[#A95815] transition hover:bg-[#F2994A] hover:text-[#25170B]"
        >
          Зберегти
        </button>
      </form>
      <Link
        href={`/admin/leads/${encodeURIComponent(lead.publicId)}?archive=open#archive-lead`}
        className="inline-flex h-10 w-full items-center justify-center rounded-[8px] border border-[#D8CFC2] bg-white px-3 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/55 hover:text-[#A95815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
      >
        В архів
      </Link>
    </div>
  );
}

function LoginPanel({ reason }: { reason?: string }) {
  const message =
    reason === "missing"
      ? "Додайте TIMBERX_ADMIN_PASSWORD або ADMIN_PASSWORD в env."
      : reason === "invalid"
        ? "Email або пароль не підійшли. Спробуйте ще раз."
        : reason === "limited"
          ? "Забагато невдалих спроб. Зачекайте 30 хвилин і спробуйте знову."
        : null;

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-10 text-[#25201A]">
      <section className="mx-auto mt-16 w-full max-w-[28rem] rounded-[12px] border border-[#E1D7C8] bg-white p-6 shadow-[0_20px_70px_rgba(80,62,43,0.12)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
          TimberX Admin
        </p>
        <h1 className="mt-3 text-2xl font-bold">Вхід до заявок</h1>
        <form action={loginAdmin} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A8176]">
              Email
            </span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@example.com"
              className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-base font-semibold text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]/70"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A8176]">
              Пароль
            </span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-base font-semibold text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]/70"
            />
          </label>
          {message ? (
            <p className="rounded-[9px] border border-[#F2994A]/25 bg-[#FFF0DF] px-3 py-2 text-sm leading-6 text-[#8B4B13]">
              {message}
            </p>
          ) : null}
          <button
            type="submit"
            className="h-12 w-full rounded-[9px] bg-[#F2994A] px-4 text-base font-bold text-[#25170B] transition hover:bg-[#de8232]"
          >
            Увійти
          </button>
        </form>
      </section>
    </main>
  );
}

function AdminSetupPanel() {
  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-10 text-[#25201A]">
      <section className="mx-auto mt-16 w-full max-w-[34rem] rounded-[12px] border border-[#F2994A]/30 bg-white p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
          Потрібне налаштування
        </p>
        <h1 className="mt-3 text-2xl font-bold">Адмін-пароль не заданий</h1>
        <p className="mt-4 text-sm leading-7 text-[#6F675E]">
          Додайте `TIMBERX_ADMIN_PASSWORD` або `ADMIN_PASSWORD` у `.env.local` та у Vercel env.
          Після цього `/admin/leads` відкриється через пароль.
        </p>
      </section>
    </main>
  );
}

function SummaryBar({ leads }: { leads: AdminLead[] }) {
  const newCount = leads.filter((lead) => lead.status === "new").length;
  const inProgressCount = leads.filter((lead) => lead.status === "in_progress").length;
  const hotCount = leads.filter((lead) => lead.priority === "hot").length;
  const unreadClientCount = new Set(
    leads.filter((lead) => lead.unreadMessageCount > 0).map((lead) => lead.client.id),
  ).size;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {[
        ["Всього", leads.length],
        ["Нові", newCount],
        ["В роботі", inProgressCount],
        ["Гарячі", hotCount],
        ["Клієнти з новими повідомленнями", unreadClientCount],
      ].map(([label, value]) => (
        <div key={label} className="rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-5">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#8A8176]">{label}</p>
          <p className="mt-2 text-3xl font-bold text-[#25201A]">{value}</p>
        </div>
      ))}
    </div>
  );
}

function Filters({
  status,
  priority,
  channel,
  direction,
  clientType,
  relationshipStatus,
  q,
  view,
  archive,
}: {
  status?: string;
  priority?: string;
  channel?: string;
  direction?: string;
  clientType?: string;
  relationshipStatus?: string;
  q?: string;
  view?: string;
  archive?: "active" | "archived";
}) {
  return (
    <form className="grid gap-3 rounded-[10px] border border-[#E1D7C8] bg-white p-4 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-[minmax(240px,1fr)_repeat(6,minmax(130px,1fr))_auto]">
      <input type="hidden" name="view" value={view ?? "list"} />
      {archive === "archived" ? <input type="hidden" name="archive" value="archived" /> : null}
      <input
        name="q"
        defaultValue={q ?? ""}
        placeholder="Пошук: TX, телефон, email, клієнт"
        aria-label="Пошук заявок"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none placeholder:text-[#9A9288] focus:border-[#F2994A]/70"
      />
      <select
        name="status"
        defaultValue={status ?? ""}
        aria-label="Статус заявки"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none focus:border-[#F2994A]/70"
      >
        <option value="">Усі статуси</option>
        {Object.entries(statusLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select
        name="priority"
        defaultValue={priority ?? ""}
        aria-label="Пріоритет заявки"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none focus:border-[#F2994A]/70"
      >
        <option value="">Усі пріоритети</option>
        {Object.entries(priorityLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select
        name="channel"
        defaultValue={channel ?? ""}
        aria-label="Канал звернення"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none focus:border-[#F2994A]/70"
      >
        <option value="">Усі канали</option>
        {Object.entries(channelLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select
        name="clientType"
        defaultValue={clientType ?? ""}
        aria-label="Тип клієнта"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none focus:border-[#F2994A]/70"
      >
        <option value="">Усі типи клієнтів</option>
        {Object.entries(clientTypeLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select
        name="direction"
        defaultValue={direction ?? ""}
        aria-label="Напрям"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none focus:border-[#F2994A]/70"
      >
        <option value="">Усі напрями</option>
        {productDirectionOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <select
        name="relationshipStatus"
        defaultValue={relationshipStatus ?? ""}
        aria-label="Статус відносин"
        className="h-14 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none focus:border-[#F2994A]/70"
      >
        <option value="">Усі статуси відносин</option>
        {Object.entries(relationshipStatusLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="h-14 rounded-[9px] bg-[#F2994A] px-6 text-lg font-bold text-[#25170B] transition hover:bg-[#de8232]"
      >
        Застосувати
      </button>
    </form>
  );
}

function ScopeSwitcher({ archive }: { archive: "active" | "archived" }) {
  return (
    <nav aria-label="Стан заявок" className="flex flex-wrap gap-2">
      <Link
        href="/admin/leads"
        className={`inline-flex h-12 items-center rounded-[9px] border px-5 text-lg font-bold transition ${
          archive === "active"
            ? "border-[#F2994A]/50 bg-[#FFF0DF] text-[#A95815]"
            : "border-[#D8CFC2] bg-white text-[#5F5A54] hover:border-[#F2994A]/55 hover:text-[#A95815]"
        }`}
      >
        Робочі заявки
      </Link>
      <Link
        href="/admin/leads?archive=archived"
        className={`inline-flex h-12 items-center rounded-[9px] border px-5 text-lg font-bold transition ${
          archive === "archived"
            ? "border-[#F2994A]/50 bg-[#FFF0DF] text-[#A95815]"
            : "border-[#D8CFC2] bg-white text-[#5F5A54] hover:border-[#F2994A]/55 hover:text-[#A95815]"
        }`}
      >
        Архів
      </Link>
    </nav>
  );
}

function ViewSwitcher({ view, returnTo }: { view: string; returnTo: string }) {
  const listParams = new URLSearchParams(returnTo.split("?")[1] ?? "");
  const kanbanParams = new URLSearchParams(returnTo.split("?")[1] ?? "");

  listParams.delete("view");
  kanbanParams.set("view", "kanban");

  const listQuery = listParams.toString();
  const kanbanQuery = kanbanParams.toString();
  const listHref = listQuery ? `/admin/leads?${listQuery}` : "/admin/leads";
  const kanbanHref = kanbanQuery ? `/admin/leads?${kanbanQuery}` : "/admin/leads?view=kanban";

  return (
    <div className="flex flex-wrap gap-2">
      <Link
        href={listHref || "/admin/leads"}
        className={`inline-flex h-12 items-center rounded-[9px] border px-5 text-lg font-bold transition ${
          view === "kanban"
            ? "border-[#D8CFC2] bg-white text-[#5F5A54] hover:border-[#F2994A]/55 hover:text-[#A95815]"
            : "border-[#F2994A]/50 bg-[#FFF0DF] text-[#A95815]"
        }`}
      >
        Список
      </Link>
      <Link
        href={kanbanHref}
        className={`inline-flex h-12 items-center rounded-[9px] border px-5 text-lg font-bold transition ${
          view === "kanban"
            ? "border-[#F2994A]/50 bg-[#FFF0DF] text-[#A95815]"
            : "border-[#D8CFC2] bg-white text-[#5F5A54] hover:border-[#F2994A]/55 hover:text-[#A95815]"
        }`}
      >
        Канбан
      </Link>
    </div>
  );
}

function LeadRow({ lead, returnTo, pilot }: { pilot: boolean; lead: AdminLead; returnTo: string }) {
  const primaryContact = getPrimaryContact(lead.contacts);
  const clientName = lead.client.company ?? lead.client.name ?? "Клієнт без імені";
  const project = lead.projectType ?? "Не уточнено";

  return (
    <article className="grid gap-5 border-t border-[#E8DED1] px-5 py-6 transition hover:bg-[#FFF8EF] xl:grid-cols-[170px_minmax(150px,0.55fr)_minmax(230px,0.9fr)_minmax(280px,1.1fr)_minmax(230px,0.9fr)_minmax(210px,0.7fr)]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/leads/${lead.publicId}`} className="break-words text-lg font-bold text-[#A95815] hover:text-[#F2994A]">
            {lead.publicId}{lead.projectTitle ? ` · ${lead.projectTitle}` : ""}
          </Link>
          {pilot && (
            <Link prefetch={false} href={`/admin/leads/${encodeURIComponent(lead.publicId)}/?view=pilot`}
              className="rounded-md border border-[#D8CFC2] px-2 py-1 text-sm font-semibold text-[#305348]">
              Нова картка
            </Link>
          )}
          {lead.unreadMessageCount > 0 ? (
            <span className="inline-flex min-h-7 items-center rounded-full border border-[#F2994A]/45 bg-[#FFF0DF] px-2.5 text-xs font-bold text-[#8B4B13]">
              Нових: {lead.unreadMessageCount}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-base font-semibold text-[#8A8176]">{formatDate(lead.createdAt)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <PriorityBadge priority={lead.priority} />
        </div>
      </div>

      <div>
        <StatusControl lead={lead} returnTo={returnTo} />
      </div>

      <div>
        <p className="text-lg font-bold text-[#25201A]">{clientName}</p>
        <p className="mt-1 text-sm font-semibold uppercase tracking-[0.14em] text-[#8A8176]">
          {labelFromMap(channelLabels, lead.initialChannel)}
        </p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold text-[#5F5A54]">
          <span className="rounded-full border border-[#E3DBD0] bg-[#FBFAF7] px-2.5 py-1">
            {lead.client.clientType === "other" && lead.client.clientTypeOther
              ? `Інше: ${lead.client.clientTypeOther}`
              : labelFromMap(clientTypeLabels, lead.client.clientType)}
          </span>
          <span className="rounded-full border border-[#F2994A]/35 bg-[#FFF8EF] px-2.5 py-1 text-[#8B4B13]">
            {lead.client.relationshipStatus === "other" && lead.client.relationshipStatusOther
              ? `Інше: ${lead.client.relationshipStatusOther}`
              : labelFromMap(relationshipStatusLabels, lead.client.relationshipStatus)}
          </span>
        </div>
        {primaryContact ? (
          <p className="mt-2 text-lg text-[#5F5A54]">{primaryContact.value}</p>
        ) : null}
      </div>

      <div>
        <p className="text-lg font-semibold text-[#25201A]">
          {lead.productInterest === "Інше" && lead.productInterestOther
            ? `Інше: ${lead.productInterestOther}`
            : getProductDirectionLabel(lead.productInterest)}
        </p>
        <p className="mt-1 text-lg leading-7 text-[#6F675E]">{project}</p>
        <div className="mt-2 flex flex-wrap gap-2 text-base font-semibold text-[#8A8176]">
          {lead.scale ? <span>{lead.scale}</span> : null}
          {lead.location ? <span>{lead.location}</span> : null}
          {lead.timeline ? <span>{lead.timeline}</span> : null}
        </div>
      </div>

      <div>
        <ContactList contacts={lead.contacts} />
      </div>

      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8A8176]">
          {lead.sourceCta ?? "Без CTA"}
        </p>
        <p className="mt-2 break-words text-base leading-6 text-[#6F675E]">{lead.sourcePage ?? "manual / direct"}</p>
        {lead.latestEvent ? (
          <p className="mt-3 text-sm leading-5 text-[#8A8176]">
            Активність: {formatDate(lead.latestEvent.createdAt)}
          </p>
        ) : null}
        {lead.lastMessageAt ? (
          <p className="mt-2 text-sm leading-5 text-[#8A8176]">
            Листування: {formatDate(lead.lastMessageAt)}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function LeadsTable({ leads, returnTo, pilot }: { pilot: boolean; leads: AdminLead[]; returnTo: string }) {
  if (!leads.length) {
    return (
      <div className="rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-10 text-center text-[#25201A]">
        <p className="text-lg font-bold">Заявок не знайдено</p>
        <p className="mt-2 text-sm text-[#6F675E]">Змініть фільтри або перевірте нові звернення пізніше.</p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-[10px] border border-[#E1D7C8] bg-white">
      <div className="hidden grid-cols-[170px_minmax(150px,0.55fr)_minmax(230px,0.9fr)_minmax(280px,1.1fr)_minmax(230px,0.9fr)_minmax(210px,0.7fr)] gap-5 bg-[#F4EFE8] px-5 py-4 text-sm font-bold uppercase tracking-[0.14em] text-[#8A8176] xl:grid">
        <span>Заявка</span>
        <span>Статус</span>
        <span>Клієнт</span>
        <span>Запит</span>
        <span>Контакти</span>
        <span>Джерело</span>
      </div>
      {leads.map((lead) => (
        <LeadRow pilot={pilot} key={lead.id} lead={lead} returnTo={returnTo} />
      ))}
    </section>
  );
}

export default async function AdminLeadsPage({ searchParams }: PageProps) {
  const rawSearchParams = (await searchParams) ?? {};
  const authReason = firstValue(rawSearchParams.auth);

  if (!isAdminConfigured()) {
    return <AdminSetupPanel />;
  }

  if (!(await isAdminAuthenticated())) {
    return <LoginPanel reason={authReason} />;
  }

  const pilot = !cardIsDefault() && await canViewCardPilot();
  const adminRole = await getAdminRole();
  const actorName = await getAdminActorName();

  const status = firstValue(rawSearchParams.status);
  const priority = firstValue(rawSearchParams.priority);
  const channel = firstValue(rawSearchParams.channel);
  const direction = firstValue(rawSearchParams.direction);
  const clientType = firstValue(rawSearchParams.clientType);
  const relationshipStatus = firstValue(rawSearchParams.relationshipStatus);
  const q = firstValue(rawSearchParams.q);
  const saved = firstValue(rawSearchParams.saved);
  const archive = firstValue(rawSearchParams.archive) === "archived" ? "archived" : "active";
  const view = archive === "active" && firstValue(rawSearchParams.view) === "kanban" ? "kanban" : "list";
  const pendingContacts = selectSupabaseRows({table:"lead_events", select:"id", limit:1,
        filters:{"metadata->>routing":"pending"},
        rawFilters:{event_type:"in.(truss_contact_confirmed,frame_contact_confirmed,glulam_contact_confirmed,modular_contact_confirmed,general_contact_confirmed)",lead_id:"is.null"}}).catch(() => null);
  const simpleListAvailable =
    process.env.TIMBERX_CRM_SIMPLE_LIST === "1" &&
    cardIsDefault() && adminRole &&
    await workEnabled() && await pilotChatEnabled();
  if (simpleListAvailable && adminRole &&
      (!firstValue(rawSearchParams.view) || view === "kanban") &&
      ![status, priority, channel, direction, clientType, relationshipStatus, q].some(Boolean)) {
    const [snapshot, pending] = await Promise.all([
      listSnapshot(archive==="archived").catch(() => null),
      pendingContacts,
    ]);
    if (!snapshot) return <main className="p-8">Не вдалося завантажити список. <a className="underline" href={archive==="archived"?"?view=list&archive=archived":"?view=list"}>Відкрити попередній список</a></main>;
    return <LeadList needsRouting={pending?.length !== 0} key={archive+view} archived={archive==="archived"} initialBoard={view==="kanban"}
      labels={{channel:channelLabels,priority:priorityLabels,clientType:clientTypeLabels,relation:relationshipStatusLabels}} {...snapshot} owners={crmOwners()} role={adminRole} actor={actorName} stages={statusLabels} />;
  }
  const returnTo = createReturnTo({
    status,
    priority,
    channel,
    direction,
    clientType,
    relationshipStatus,
    q,
    view,
    archive,
  });
  let leads: AdminLead[] = [];
  let errorMessage: string | null = null;

  try {
    leads = await getAdminLeads({
      status,
      priority,
      channel,
      direction,
      clientType,
      relationshipStatus,
      q,
      archive,
    });
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Не вдалося отримати заявки.";
  }

  const pending = await pendingContacts;
  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-6 text-[#25201A] md:px-6 lg:px-8">
      <div className="mx-auto max-w-[96rem]">
        {pending?.length !== 0 && <Link className="mb-3 block rounded bg-amber-100 p-3" href="/admin/leads/linking/">
          Перевірити звернення для вибору заявки →
        </Link>}
        {simpleListAvailable && (
          <Link
            href={archive === "archived" ? "/admin/leads/?archive=archived" : "/admin/leads/"}
            prefetch={false}
            className="mb-4 inline-flex min-h-11 items-center rounded-[9px] bg-[#1B302A] px-4 py-2 font-semibold text-white hover:bg-[#305348] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#305348]"
          >
            ← До нового списку
          </Link>
        )}
        <header className="flex flex-col gap-4 border-b border-[#E1D7C8] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
              TimberX Admin
            </p>
            <h1 className="mt-2 text-4xl font-bold tracking-normal">Заявки</h1>
            <p className="mt-2 max-w-3xl text-lg leading-8 text-[#6F675E]">
              {archive === "archived"
                ? "Архівні заявки зберігають клієнта, історію, файли та зв’язок із Leeloo. Їх можна повернути в роботу."
                : "Робочий список для менеджерів: хто звернувся, що потрібно, як звʼязатися і який наступний крок."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="flex h-12 items-center rounded-[9px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54]">
              {actorName} · {adminRole === "director" ? "Директор" : "Менеджер"}
            </div>
            {adminRole === "director" ? (
              <>
                <Link
                  href="/admin/dashboard"
                  className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
                >
                  Дашборд
                </Link>
                <Link
                  href="/admin/clients/duplicates"
                  className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                >
                  Дублікати клієнтів
                </Link>
              </>
            ) : null}
            <Link
              href="/admin/leads/new"
              className="inline-flex h-12 items-center justify-center rounded-[9px] bg-[#F2994A] px-5 text-lg font-bold text-[#25170B] transition hover:bg-[#de8232]"
            >
              Нова заявка
            </Link>
            <form action={logoutAdmin}>
              <button
                type="submit"
                className="h-12 rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
              >
                Вийти
              </button>
            </form>
          </div>
        </header>

        <div className="mt-5 space-y-4">
          {saved === "archived" || saved === "restored" ? (
            <section className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-700">
              {saved === "archived" ? "Заявку переміщено в архів." : "Заявку повернено в роботу."}
            </section>
          ) : null}
          <SummaryBar leads={leads} />
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <ScopeSwitcher archive={archive} />
            {archive === "active" ? <ViewSwitcher view={view} returnTo={returnTo} /> : null}
          </div>
          <Filters
            status={status}
            priority={priority}
            channel={channel}
            direction={direction}
            clientType={clientType}
            relationshipStatus={relationshipStatus}
            q={q}
            view={view}
            archive={archive}
          />
          {errorMessage ? (
            <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">
              {errorMessage}
            </section>
          ) : view === "kanban" ? (
            <LeadsKanbanBoard pilot={pilot} key={returnTo} leads={leads} />
          ) : (
            <LeadsTable pilot={pilot} leads={leads} returnTo={returnTo} />
          )}
        </div>
      </div>
    </main>
  );
}
