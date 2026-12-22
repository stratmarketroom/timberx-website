import { kyivTimeZone } from "@/lib/admin/kyiv-time";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminActorName, isDirectorAuthenticated } from "@/lib/admin/auth";
import {
  getAdminClientDuplicateWorkspace,
  type AdminMergeClient,
  type AdminMergePreview,
} from "@/lib/admin/client-duplicates";
import { getProductDirectionLabel } from "@/lib/product-catalog";
import { mergeClientsAction } from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Дублікати клієнтів | TimberX Admin",
  robots: { index: false, follow: false },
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

const contactLabels: Record<string, string> = {
  phone: "Телефон",
  email: "Email",
  telegram: "Telegram",
  viber: "Viber",
  whatsapp: "WhatsApp",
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

const relationshipLabels: Record<string, string> = {
  regular: "Звичайний",
  returning: "Постійний клієнт",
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

function clientName(client: AdminMergeClient) {
  return client.company || client.name || "Клієнт без імені";
}

function clientLeadLabel(client: AdminMergeClient) {
  if (!client.leads.length) return "заявок немає";

  const visibleLeadIds = client.leads.slice(0, 3).map((lead) => lead.publicId);
  const remainingCount = client.leads.length - visibleLeadIds.length;
  return `заявки: ${visibleLeadIds.join(", ")}${remainingCount > 0 ? `, +${remainingCount}` : ""}`;
}

function classification(client: AdminMergeClient) {
  const type =
    client.clientType === "other" && client.clientTypeOther
      ? `Інше: ${client.clientTypeOther}`
      : clientTypeLabels[client.clientType ?? "unknown"] ?? "Не визначено";
  const relationship =
    client.relationshipStatus === "other" && client.relationshipStatusOther
      ? `Інше: ${client.relationshipStatusOther}`
      : relationshipLabels[client.relationshipStatus ?? "regular"] ?? "Звичайний";
  return `${type} · ${relationship}`;
}

function errorMessage(value: string | undefined) {
  switch (value) {
    case "confirm":
      return "Оберіть основного клієнта та підтвердьте об’єднання.";
    case "target":
      return "Основним можна вибрати лише одного з двох клієнтів у порівнянні.";
    case "channel_conflict":
      return "У клієнтів різні чати одного каналу. Спочатку визначте правильний чат, дані не змінено.";
    case "already_merged":
      return "Один із клієнтів уже об’єднаний. Оновіть сторінку.";
    case "not_found":
      return "Одного з клієнтів не знайдено. Дані не змінено.";
    case "migration_missing":
      return "Транзакційний merge ще не активований у базі. Дані не змінено.";
    case "archive_all":
      return "Не можна архівувати всі заявки. Залиште щонайменше одну активну заявку.";
    case "archive_won":
      return "Виграну заявку не можна архівувати як дубль.";
    case "archive_invalid":
      return "Одна з обраних заявок вже змінена. Оновіть сторінку та перевірте вибір.";
    case "unknown":
      return "Не вдалося об’єднати клієнтів. Дані не змінено, деталі записано в серверний журнал.";
    default:
      return null;
  }
}

function ClientSummary({ client }: { client: AdminMergeClient }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xl font-bold text-[#25201A]">{clientName(client)}</h3>
      </div>
      <p className="mt-1 text-sm font-semibold text-[#6F675E]">{classification(client)}</p>
      <p className="mt-1 text-xs text-[#8A8176]">Створено {formatDate(client.createdAt)}</p>

      <div className="mt-4 border-t border-[#E8DED1] pt-4">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8A8176]">Контакти</p>
        {client.contacts.length ? (
          <ul className="mt-2 space-y-2">
            {client.contacts.map((contact) => (
              <li key={contact.id} className="flex flex-wrap items-center gap-2 text-sm text-[#5F5A54]">
                <span className="font-bold">{contactLabels[contact.type] ?? contact.type}</span>
                <span className="break-all">{contact.value}</span>
                {contact.isPrimary ? (
                  <span className="rounded-full border border-[#F2994A]/35 bg-[#FFF8EF] px-2 py-0.5 text-[11px] font-bold text-[#8B4B13]">
                    основний
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-[#8A8176]">Контактів немає.</p>
        )}
      </div>

      <div className="mt-4 border-t border-[#E8DED1] pt-4">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8A8176]">Чати Leeloo</p>
        {client.channels.length ? (
          <ul className="mt-2 space-y-2 text-sm text-[#5F5A54]">
            {client.channels.map((channel) => (
              <li key={channel.id}>
                <span className="font-bold">{channel.channelType || "Канал не визначено"}</span>
                {channel.displayName ? ` · ${channel.displayName}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-[#8A8176]">Чат не прив’язаний.</p>
        )}
      </div>

      <div className="mt-4 border-t border-[#E8DED1] pt-4">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8A8176]">TX-заявки</p>
        {client.leads.length ? (
          <ul className="mt-2 divide-y divide-[#EEE6DC]">
            {client.leads.map((lead) => (
              <li key={lead.id} className="py-2 first:pt-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/admin/leads/${encodeURIComponent(lead.publicId)}`}
                    className="font-bold text-[#A95815] hover:text-[#F2994A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                  >
                    {lead.publicId}
                  </Link>
                  <span className="text-xs font-bold text-[#6F675E]">
                    {statusLabels[lead.status] ?? lead.status}{lead.isArchived ? " · архів" : ""}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#6F675E]">
                  {getProductDirectionLabel(lead.productInterest)}{lead.location ? ` · ${lead.location}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-[#8A8176]">Заявок немає.</p>
        )}
      </div>
    </div>
  );
}

function PairSelector({ clients, leftId, rightId }: { clients: AdminMergeClient[]; leftId?: string; rightId?: string }) {
  return (
    <form method="get" className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
      <label>
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#8A8176]">Клієнт 1</span>
        <select
          name="left"
          required
          defaultValue={leftId ?? ""}
          className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 text-sm font-semibold text-[#25201A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
        >
          <option value="">Оберіть клієнта</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>{clientName(client)} · {clientLeadLabel(client)}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#8A8176]">Клієнт 2</span>
        <select
          name="right"
          required
          defaultValue={rightId ?? ""}
          className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 text-sm font-semibold text-[#25201A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
        >
          <option value="">Оберіть клієнта</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>{clientName(client)} · {clientLeadLabel(client)}</option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="h-12 rounded-[9px] border border-[#F2994A]/55 bg-white px-5 text-sm font-bold text-[#A95815] transition hover:bg-[#FFF0DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
      >
        Порівняти
      </button>
    </form>
  );
}

function RecordCounts({ preview, clientId }: { preview: AdminMergePreview; clientId: string }) {
  const files = preview.files.filter((item) => item.clientId === clientId);
  const events = preview.events.filter((item) => item.clientId === clientId);
  const webhooks = preview.webhooks.filter((item) => item.clientId === clientId);

  return (
    <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#E8DED1] pt-4 text-center">
      <div>
        <p className="text-lg font-bold text-[#25201A]">{files.length}</p>
        <p className="text-xs text-[#8A8176]">файлів</p>
      </div>
      <div>
        <p className="text-lg font-bold text-[#25201A]">{events.length}</p>
        <p className="text-xs text-[#8A8176]">подій</p>
      </div>
      <div>
        <p className="text-lg font-bold text-[#25201A]">{webhooks.length}</p>
        <p className="text-xs text-[#8A8176]">webhook</p>
      </div>
    </div>
  );
}

export default async function ClientDuplicatesPage({ searchParams }: PageProps) {
  if (!(await isDirectorAuthenticated())) redirect("/admin/leads?auth=invalid");

  const params = (await searchParams) ?? {};
  const leftId = firstValue(params.left);
  const rightId = firstValue(params.right);
  const query = firstValue(params.q);
  const saved = firstValue(params.saved);
  const error = errorMessage(firstValue(params.error));
  const actor = await getAdminActorName();
  let workspace: Awaited<ReturnType<typeof getAdminClientDuplicateWorkspace>> | null = null;
  let loadingError: string | null = null;

  try {
    workspace = await getAdminClientDuplicateWorkspace({ leftClientId: leftId, rightClientId: rightId, query });
  } catch (workspaceError) {
    console.error("Client duplicate workspace load failed", workspaceError);
    loadingError = "Не вдалося завантажити клієнтів. Дані не змінено, спробуйте оновити сторінку.";
  }

  const clientsById = new Map((workspace?.clients ?? []).map((client) => [client.id, client]));

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-6 text-[#25201A] md:px-6 lg:px-8">
      <div className="mx-auto max-w-[92rem]">
        <header className="flex flex-col gap-4 border-b border-[#E1D7C8] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Адміністрування CRM</p>
            <h1 className="mt-2 text-4xl font-bold">Дублікати клієнтів</h1>
            <p className="mt-2 max-w-3xl text-lg leading-8 text-[#6F675E]">
              Заявки залишаються окремими. Об’єднання переносить контакти, чати й історію до одного клієнта без зміни TX-кодів.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <span className="inline-flex h-12 items-center rounded-[9px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54]">
              {actor} · Директор
            </span>
            <Link
              href="/admin/leads"
              className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
            >
              До заявок
            </Link>
          </div>
        </header>

        <div className="mt-5 space-y-4">
          {saved === "merged" ? (
            <section className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-800">
              Клієнтів об’єднано. Основну картку, TX-заявки та історію збережено.
            </section>
          ) : null}
          {error ? (
            <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700" role="alert">
              {error}
            </section>
          ) : null}
          {loadingError ? (
            <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-4 text-base font-semibold text-red-700">
              {loadingError}
            </section>
          ) : workspace ? (
            <>
              <section className="rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <h2 className="text-xl font-bold">Знайти й порівняти</h2>
                    <p className="mt-1 text-sm leading-6 text-[#6F675E]">
                      Пошук працює за номером TX-заявки, ім’ям, компанією або контактом.
                    </p>
                  </div>
                  <form method="get" className="flex w-full max-w-xl gap-2">
                    <input
                      name="q"
                      defaultValue={query ?? ""}
                      placeholder="TX-заявка, клієнт, компанія, телефон або email"
                      className="h-12 min-w-0 flex-1 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 text-sm font-semibold outline-none focus:border-[#F2994A]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                    />
                    <button type="submit" className="h-12 rounded-[9px] bg-[#F2994A] px-5 text-sm font-bold text-[#25170B] transition hover:bg-[#de8232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]">
                      Знайти
                    </button>
                  </form>
                </div>
                <div className="mt-5 border-t border-[#E8DED1] pt-5">
                  <PairSelector clients={workspace.clients} leftId={leftId} rightId={rightId} />
                </div>
              </section>

              {workspace.preview ? (
                <section className="rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-5">
                  <div className="flex flex-col gap-2 border-b border-[#E8DED1] pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#A95815]">Перед об’єднанням</p>
                      <h2 className="mt-1 text-2xl font-bold">Порівняйте обидві картки</h2>
                    </div>
                    <span className="text-sm font-semibold text-[#6F675E]">Фізичне видалення не виконується</span>
                  </div>

                  <div className="grid gap-0 lg:grid-cols-2 lg:divide-x lg:divide-[#E8DED1]">
                    {[workspace.preview.left, workspace.preview.right].map((client) => (
                      <article key={client.id} className="py-5 first:lg:pr-6 last:lg:pl-6">
                        <ClientSummary client={client} />
                        <RecordCounts preview={workspace.preview!} clientId={client.id} />
                      </article>
                    ))}
                  </div>

                  {workspace.preview.channelConflicts.length ? (
                    <div className="rounded-[9px] border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-800">
                      Об’єднання заблоковано: різні чати для каналу {workspace.preview.channelConflicts.join(", ")}. Спочатку потрібне ручне рішення.
                    </div>
                  ) : (
                    <form action={mergeClientsAction} className="border-t border-[#E8DED1] pt-5">
                      <input type="hidden" name="leftClientId" value={workspace.preview.left.id} />
                      <input type="hidden" name="rightClientId" value={workspace.preview.right.id} />
                      <fieldset>
                        <legend className="text-base font-bold">Який клієнт залишається основним?</legend>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {[workspace.preview.left, workspace.preview.right].map((client) => (
                            <label key={client.id} className="flex cursor-pointer items-start gap-3 rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 py-3 transition hover:border-[#F2994A]/60 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#A95815]">
                              <input
                                type="radio"
                                name="targetClientId"
                                value={client.id}
                                required
                                className="mt-1 h-5 w-5 accent-[#F2994A]"
                              />
                              <span>
                                <span className="block font-bold text-[#25201A]">{clientName(client)}</span>
                                <span className="mt-1 block text-sm text-[#6F675E]">{clientLeadLabel(client)}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <fieldset className="mt-5 border-t border-[#E8DED1] pt-5">
                        <legend className="text-base font-bold">Які заявки є дублями?</legend>
                        <p className="mt-1 text-sm leading-6 text-[#6F675E]">
                          Позначте лише повторні заявки. Вони одразу перейдуть в архів, а усі інші залишаться в основного клієнта.
                        </p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {[workspace.preview.left, workspace.preview.right].flatMap((client) =>
                            client.leads.filter((lead) => !lead.isArchived).map((lead) => {
                              const cannotArchive = lead.status === "won";
                              return (
                                <label key={lead.id} className={`flex items-start gap-3 rounded-[9px] border px-4 py-3 ${cannotArchive ? "cursor-not-allowed border-[#E3DBD0] bg-[#F4EFE8] opacity-70" : "cursor-pointer border-[#D8CFC2] bg-[#FBFAF7] transition hover:border-[#F2994A]/60"}`}>
                                  <input
                                    type="checkbox"
                                    name="archiveLeadId"
                                    value={lead.id}
                                    disabled={cannotArchive}
                                    className="mt-1 h-5 w-5 accent-[#F2994A]"
                                  />
                                  <span>
                                    <span className="block font-bold text-[#25201A]">{lead.publicId} · {clientName(client)}</span>
                                    <span className="mt-1 block text-sm text-[#6F675E]">
                                      {getProductDirectionLabel(lead.productInterest)}{lead.location ? ` · ${lead.location}` : ""} · {statusLabels[lead.status] ?? lead.status}
                                    </span>
                                    {cannotArchive ? <span className="mt-1 block text-xs font-semibold text-[#8A8176]">Виграна заявка не може бути дублем</span> : null}
                                  </span>
                                </label>
                              );
                            }),
                          )}
                        </div>
                      </fieldset>
                      <label className="mt-4 flex items-start gap-3 text-sm font-semibold leading-6 text-[#5F5A54]">
                        <input type="checkbox" name="confirmMerge" value="yes" required className="mt-1 h-5 w-5 accent-[#F2994A]" />
                        Я перевірив контакти, чат і TX-заявки. Позначені дублі перейдуть в архів, а історія залишиться в аудиті.
                      </label>
                      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="max-w-[65ch] text-sm leading-6 text-[#8A8176]">
                          Операція виконується однією транзакцією. Якщо перенесення будь-якого запису не вдасться, зміни буде скасовано повністю.
                        </p>
                        <button type="submit" className="h-12 rounded-[9px] bg-[#F2994A] px-5 text-sm font-bold text-[#25170B] transition hover:bg-[#de8232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]">
                          Об’єднати клієнтів
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              ) : null}

              <section className="rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">Можливі дублікати</h2>
                    <p className="mt-1 text-sm leading-6 text-[#6F675E]">
                      Телефон та email є сильними збігами. Ім’я, компанія, месенджер і локація лише підказують перевірку.
                    </p>
                  </div>
                  <span className="rounded-full border border-[#D8CFC2] bg-[#FBFAF7] px-3 py-1.5 text-sm font-bold text-[#5F5A54]">
                    {workspace.candidates.length}
                  </span>
                </div>

                {workspace.candidates.length ? (
                  <div className="mt-4 divide-y divide-[#E8DED1] border-y border-[#E8DED1]">
                    {workspace.candidates.map((candidate) => {
                      const left = clientsById.get(candidate.leftClientId);
                      const right = clientsById.get(candidate.rightClientId);
                      if (!left || !right) return null;
                      return (
                        <article key={`${candidate.leftClientId}:${candidate.rightClientId}`} className="grid gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                          <div>
                            <p className="font-bold text-[#25201A]">{clientName(left)} <span className="text-[#8A8176]">і</span> {clientName(right)}</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${candidate.strength === "strong" ? "border-amber-300 bg-amber-50 text-amber-800" : "border-[#D8CFC2] bg-[#FBFAF7] text-[#6F675E]"}`}>
                                {candidate.strength === "strong" ? "Сильний збіг" : "Підказка"}
                              </span>
                              {candidate.reasons.map((reason) => (
                                <span key={reason} className="rounded-full border border-[#E3DBD0] bg-white px-2.5 py-1 text-xs font-semibold text-[#6F675E]">{reason}</span>
                              ))}
                            </div>
                          </div>
                          <Link
                            href={`/admin/clients/duplicates?left=${encodeURIComponent(left.id)}&right=${encodeURIComponent(right.id)}`}
                            className="inline-flex h-11 items-center justify-center rounded-[9px] border border-[#F2994A]/55 bg-white px-4 text-sm font-bold text-[#A95815] transition hover:bg-[#FFF0DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                          >
                            Порівняти
                          </Link>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-4 rounded-[9px] border border-emerald-200 bg-emerald-50 px-4 py-4">
                    <p className="font-bold text-emerald-800">Автоматичних кандидатів немає</p>
                    <p className="mt-1 text-sm leading-6 text-emerald-800">
                      Точних дублів за телефоном або email не знайдено. Для окремої перевірки виберіть двох клієнтів вище.
                    </p>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </main>
  );
}
