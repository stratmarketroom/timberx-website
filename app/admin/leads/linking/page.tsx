import { contactDetails, contactTitleByCta } from "@/lib/admin/product-contact";
import { kyivTimeZone } from "@/lib/admin/kyiv-time";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminActorName, getAdminRole, isAdminAuthenticated, isAdminConfigured } from "@/lib/admin/auth";
import { getUnresolvedLeelooWorkQueue, type AdminLead } from "@/lib/admin/leads";
import { getProductDirectionLabel } from "@/lib/product-catalog";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { assignLeelooQueueItemAction, routeFrameContact } from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Прив’язування повідомлень | TimberX Admin",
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

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: kyivTimeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function clientLabel(client: { name: string | null; company: string | null }) {
  return client.company ?? client.name ?? "Клієнт без імені";
}

function leadDescription(lead: AdminLead) {
  const direction = getProductDirectionLabel(lead.productInterest);
  const project = lead.projectType;
  const details = project ? `${direction}, ${project}` : direction;

  return lead.projectTitle ? `${lead.projectTitle} — ${details}` : details;
}

function errorMessage(value: string | undefined) {
  switch (value) {
    case "already_linked":
      return "Повідомлення вже прив’язано до іншої заявки. Чергу оновлено.";
    case "client_mismatch":
      return "Обрана заявка належить іншому клієнту. Дані не змінено.";
    case "resolved":
      return "Це повідомлення вже не потребує ручного прив’язування.";
    case "not_found":
      return "Заявку або повідомлення не знайдено. Оновіть сторінку.";
    case "frame":
      return "Не вдалося розподілити звернення. Перевірте, чи його вже опрацювали.";
    case "unknown":
      return "Не вдалося прив’язати повідомлення. Дані не змінено, спробуйте ще раз.";
    default:
      return null;
  }
}

export default async function LeelooLinkingQueuePage({ searchParams }: PageProps) {
  if (!isAdminConfigured() || !(await isAdminAuthenticated())) {
    redirect("/admin/leads?auth=invalid");
  }

  const params = (await searchParams) ?? {};
  const saved = firstValue(params.saved);
  const linkedLead = firstValue(params.lead);
  const error = errorMessage(firstValue(params.error));
  const [actorName, adminRole] = await Promise.all([getAdminActorName(), getAdminRole()]);
  let queue: Awaited<ReturnType<typeof getUnresolvedLeelooWorkQueue>> = [];
  let contacts: Awaited<ReturnType<typeof pendingContacts>> = [];
  let loadingError: string | null = null;

  try {
    [queue, contacts] = await Promise.all([getUnresolvedLeelooWorkQueue(), pendingContacts()]);
  } catch (queueError) {
    console.error("Leeloo linking queue load failed", queueError);
    loadingError = "Не вдалося завантажити чергу. Спробуйте оновити сторінку.";
  }

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-6 text-[#25201A] md:px-6 lg:px-8">
      <div className="mx-auto max-w-[88rem]">
        <header className="flex flex-col gap-4 border-b border-[#E1D7C8] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
              Робоча черга менеджера
            </p>
            <h1 className="mt-2 text-4xl font-bold tracking-normal">Прив’язування повідомлень</h1>
            <p className="mt-2 max-w-3xl text-lg leading-8 text-[#6F675E]">
              Виберіть TX-заявку, якої стосується повідомлення. Клієнт і чат залишаться спільними,
              заявки та їхні історії залишаться окремими.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="flex h-12 items-center rounded-[9px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54]">
              {actorName} · {adminRole === "director" ? "Директор" : "Менеджер"}
            </div>
            <Link
              href="/admin/leads"
              className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
            >
              До заявок
            </Link>
          </div>
        </header>

        <div className="mt-5 space-y-4">
          {saved === "linked" && linkedLead ? (
            <section className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-700">
              Повідомлення прив’язано до {linkedLead}. Воно прибрано з черги й додано в історію заявки.
            </section>
          ) : null}
          {error ? (
            <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700">
              {error}
            </section>
          ) : null}
          {contacts.map(({ event, candidates, client, direction, answers }) => (
            <section key={String(event.id)} className="rounded-lg border border-amber-300 bg-white p-5">
              <h2 className="font-bold">{direction} · {client}</h2>
              <p>{formatDate(String(event.created_at))} · {event.channel === "email" ? "Email" : "Telegram"} · {contactTitleByCta(event.source_cta)}</p>
              {answers && <p>{answers}</p>}
              <form action={routeFrameContact} className="mt-3 flex flex-wrap gap-3">
                <input type="hidden" name="event" value={String(event.id)} />
                <select required name="target" defaultValue="" className="max-w-full rounded border p-2">
                  <option value="" disabled>Оберіть проєкт</option>
                  {candidates.map((lead) => (
                    <option key={String(lead.public_id)} value={String(lead.public_id)}>
                      {[lead.public_id,lead.product_interest,lead.project_title,lead.location].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                  <option value="new">Інший проєкт — створити заявку</option>
                </select>
                <button className="rounded bg-amber-100 px-4 py-2 font-semibold">Підтвердити</button>
              </form>
            </section>
          ))}
          {loadingError ? (
            <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-4 text-base font-semibold text-red-700">
              {loadingError}
            </section>
          ) : queue.length ? (
            <>
              <div className="flex items-center justify-between gap-4 rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-4">
                <p className="text-lg font-bold">Очікують рішення</p>
                <span className="inline-flex min-h-9 items-center rounded-full border border-amber-300 bg-amber-50 px-3 text-sm font-bold text-amber-800">
                  {queue.length}
                </span>
              </div>

              {queue.map((item) => (
                <section key={item.id} className="overflow-hidden rounded-[10px] border border-[#E1D7C8] bg-white">
                  <div className="grid gap-5 border-b border-[#E8DED1] px-5 py-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold">{clientLabel(item.client)}</h2>
                        <span className="inline-flex min-h-7 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-800">
                          Потрібно вибрати заявку
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-lg leading-8 text-[#25201A]">
                        {item.text ?? (item.eventType === "SUBSCRIBE" ? "Клієнт підписався на канал" : "Повідомлення без тексту")}
                      </p>
                      <p className="mt-2 text-sm font-semibold text-[#8A8176]">
                        {formatDate(item.createdAt)}
                        {item.requestedLeadPublicId
                          ? ` · передано невідомий код ${item.requestedLeadPublicId}`
                          : " · код заявки не передано"}
                      </p>
                    </div>
                    {item.chatUrl ? (
                      <a
                        href={item.chatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-11 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                      >
                        Відкрити чат Leeloo
                      </a>
                    ) : null}
                  </div>

                  <div className="px-5 py-4">
                    <p className="text-sm font-bold uppercase tracking-[0.14em] text-[#8A8176]">
                      Заявки клієнта
                    </p>
                    {item.candidateLeads.length ? (
                      <div className="mt-3 divide-y divide-[#E8DED1] border-y border-[#E8DED1]">
                        {item.candidateLeads.map((lead) => (
                          <article
                            key={lead.id}
                            className="grid gap-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(13rem,0.35fr)_auto] lg:items-center"
                          >
                            <div>
                              <Link
                                href={`/admin/leads/${encodeURIComponent(lead.publicId)}`}
                                className="text-lg font-bold text-[#A95815] hover:text-[#F2994A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                              >
                                {lead.publicId}
                              </Link>
                              <p className="mt-1 text-base leading-7 text-[#5F5A54]">{leadDescription(lead)}</p>
                            </div>
                            <div className="text-sm font-semibold text-[#6F675E]">
                              <p>{statusLabels[lead.status] ?? lead.status}</p>
                              <p className="mt-1 text-[#8A8176]">Створено {formatDate(lead.createdAt)}</p>
                            </div>
                            <form action={assignLeelooQueueItemAction}>
                              <input type="hidden" name="publicId" value={lead.publicId} />
                              <input type="hidden" name="webhookEventId" value={item.id} />
                              <button
                                type="submit"
                                className="inline-flex h-11 w-full items-center justify-center rounded-[9px] bg-[#F2994A] px-4 text-sm font-bold text-[#25170B] transition hover:bg-[#de8232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815] lg:w-auto"
                              >
                                Прив’язати до {lead.publicId}
                              </button>
                            </form>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-col gap-3 border-y border-[#E8DED1] py-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-base leading-7 text-[#6F675E]">
                          У клієнта немає неархівної заявки. Спочатку створіть окрему TX-заявку.
                        </p>
                        <Link
                          href="/admin/leads/new"
                          className="inline-flex h-11 items-center justify-center rounded-[9px] border border-[#F2994A]/55 bg-[#FFF0DF] px-4 text-sm font-bold text-[#A95815] transition hover:bg-[#F2994A] hover:text-[#25170B]"
                        >
                          Створити заявку
                        </Link>
                      </div>
                    )}
                  </div>
                </section>
              ))}
            </>
          ) : (
            <section className="rounded-[10px] border border-[#E1D7C8] bg-white px-5 py-10 text-center">
              <p className="text-xl font-bold">{contacts.length ? "Інших повідомлень немає" : "Усі повідомлення розподілено"}</p>
              <p className="mt-2 text-base leading-7 text-[#6F675E]">
                Нові повідомлення з однозначною TX-заявкою додаються до історії автоматично.
              </p>
              <Link
                href="/admin/leads"
                className="mt-5 inline-flex h-11 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
              >
                Повернутися до заявок
              </Link>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

async function pendingContacts() {
  const events = await selectSupabaseRows({
    table: "lead_events", select: "id,client_id,event_type,channel,source_cta,metadata,created_at,clients(name,company,public_id)",
    filters: { "metadata->>routing": "pending" },
    rawFilters: { event_type: "in.(truss_contact_confirmed,frame_contact_confirmed,glulam_contact_confirmed,modular_contact_confirmed,general_contact_confirmed)", lead_id: "is.null" }, order: "created_at.asc", limit: 100,
  });
  if (!events.length) return [];
  const leads = await selectSupabaseRows({
    table: "leads", select: "public_id,project_title,location,client_id,product_interest",
    rawFilters: { archived_at: "is.null", client_id: "in.(" + events.map(e => e.client_id).join(",") + ")" },
  });
  return events.map(event => {
    const owner = event.clients as Record<string, string> | null;
    const direction = event.event_type === "general_contact_confirmed" ? "Загальне звернення" :
      event.event_type === "truss_contact_confirmed" ? "Покрівельні ферми з МЗП" :
      event.event_type === "modular_contact_confirmed" ? "Модульні будинки" :
      event.event_type === "glulam_contact_confirmed" ? "Клеєний брус і конструкції" : "Каркасні будинки";
    return { event, direction, answers: contactDetails(event.metadata as Record<string, unknown>), client: owner?.company || owner?.name || owner?.public_id || "Клієнт",
      candidates: leads.filter(l => l.client_id === event.client_id && (event.event_type === "general_contact_confirmed" || l.product_interest === direction)) };
  });
}
