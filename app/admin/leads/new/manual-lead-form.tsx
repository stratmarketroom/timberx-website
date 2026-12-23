"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { getProductModelOptions, productDirectionOptions } from "@/lib/product-catalog";
import type { AdminClientLookupCandidate } from "@/lib/admin/leads";
import { createManualLeadAction, lookupManualClientAction } from "./actions";

const clientTypeLabels: Record<string, string> = {
  developer: "Девелопер",
  builder: "Забудовник",
  general_contractor: "Генпідрядник",
  community: "Громада",
  architect: "Архітектор",
  private_client: "Приватний клієнт",
  business: "Бізнес",
  other: "Інше",
};

const relationshipStatusLabels: Record<string, string> = {
  regular: "Звичайний",
  returning: "Постійний клієнт",
  partner: "Партнер",
  dealer: "Дилер",
  vip: "VIP",
  other: "Інше",
};

const sourceKindLabels: Record<string, string> = {
  call: "Дзвінок",
  meeting: "Зустріч",
  conference: "Конференція",
  referral: "Рекомендація",
  personal: "Особистий контакт",
  old_client: "Старий клієнт",
  other: "Інше",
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
  warm: "Тепла",
  hot: "Гаряча",
  cold: "Холодна",
};

const currencyLabels: Record<string, string> = {
  UAH: "UA - грн",
  EUR: "€ - євро",
  USD: "$ - долар",
};

const specialTermsUnitLabels: Record<string, string> = {
  percent: "% - відсотки",
  ...currencyLabels,
};

const contactLabels: Record<string, string> = {
  phone: "телефоном",
  email: "email",
  telegram: "Telegram",
  viber: "Viber",
};

const inputClass =
  "h-14 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none placeholder:text-[#9A9288] transition focus:border-[#F2994A]/70 focus-visible:ring-2 focus-visible:ring-[#F2994A]/25";
const textareaClass =
  "min-h-32 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 py-3 text-lg font-semibold leading-7 text-[#25201A] outline-none placeholder:text-[#9A9288] transition focus:border-[#F2994A]/70 focus-visible:ring-2 focus-visible:ring-[#F2994A]/25";
const selectClass = inputClass;

function FormField({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8A8176]">{label}</span>
      <div className="mt-2">{children}</div>
      {note ? <span className="mt-1 block text-sm leading-6 text-[#8A8176]">{note}</span> : null}
    </label>
  );
}

function OtherField({ name, label }: { name: string; label: string }) {
  return (
    <FormField label={label} note="Обов’язково для значення «Інше». У списках буде показано разом з категорією.">
      <input name={name} required maxLength={220} className={inputClass} />
    </FormField>
  );
}

function ClientMatchPanel({ candidates, loading }: { candidates: AdminClientLookupCandidate[] | null; loading: boolean }) {
  if (loading) {
    return <p className="text-sm font-semibold text-[#6F675E]">Перевіряємо контакти…</p>;
  }

  if (candidates === null) {
    return <p className="text-sm leading-6 text-[#8A8176]">Перевірка не створює заявку й не змінює дані.</p>;
  }

  if (!candidates.length) {
    return (
      <p className="rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 py-3 text-sm font-semibold text-[#5F5A54]">
        Збігів не знайдено. Після збереження буде створено нового клієнта.
      </p>
    );
  }

  return (
    <div className="grid gap-3" aria-live="polite">
      {candidates.map((candidate) => (
        <div key={candidate.id} className="rounded-[9px] border border-[#F2994A]/45 bg-[#FFF8EF] px-4 py-4">
          <p className="text-base font-bold text-[#25201A]">
            Знайдено клієнта: {candidate.company || candidate.name || candidate.publicId || "Без назви"}
          </p>
          <p className="mt-1 text-sm leading-6 text-[#6F675E]">
            Збіг за {candidate.matchedBy.map((type) => contactLabels[type] ?? type).join(", ")}. Нова TX-заявка буде додана до цього клієнта.
          </p>
          {candidate.leads.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {candidate.leads.map((lead) => (
                <span key={lead.publicId} className="rounded-full border border-[#E3DBD0] bg-white px-3 py-1 text-xs font-bold text-[#5F5A54]">
                  {lead.publicId} · {statusLabels[lead.status] ?? lead.status}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#8A8176]">Попередніх заявок у CRM немає.</p>
          )}
        </div>
      ))}
      {candidates.length > 1 ? (
        <p className="rounded-[9px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
          Різні контакти належать різним клієнтам. Не створюйте заявку, доки адміністратор не перевірить дублікати.
        </p>
      ) : null}
    </div>
  );
}

export function ManualLeadForm({owners=[]}:{owners?:{name:string;id:string}[]}) {
  const [clientType, setClientType] = useState("");
  const [relationshipStatus, setRelationshipStatus] = useState("");
  const [sourceKind, setSourceKind] = useState("");
  const [productInterest, setProductInterest] = useState("");
  const [projectType, setProjectType] = useState("");
  const [contacts, setContacts] = useState({ phone: "", email: "", telegram: "", viber: "" });
  const [candidates, setCandidates] = useState<AdminClientLookupCandidate[] | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function updateContact(name: keyof typeof contacts, value: string) {
    setContacts((current) => ({ ...current, [name]: value }));
    setCandidates(null);
    setLookupError(null);
  }

  function checkClient() {
    if (!Object.values(contacts).some((value) => value.trim())) {
      setLookupError("Спочатку введіть хоча б один контакт.");
      return;
    }

    setLookupError(null);
    startTransition(async () => {
      try {
        setCandidates(await lookupManualClientAction(contacts));
      } catch {
        setLookupError("Не вдалося перевірити клієнта. Оновіть сторінку та спробуйте ще раз.");
      }
    });
  }

  return (
    <form action={createManualLeadAction} className="grid gap-4">
      <section className="rounded-[10px] border border-[#E1D7C8] bg-white">
        <div className="border-b border-[#EEE6DC] px-4 py-3">
          <h2 className="text-base font-bold uppercase tracking-[0.14em] text-[#8A8176]">Клієнт і контакти</h2>
        </div>
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <FormField label="Ім'я">
            <input name="name" className={inputClass} />
          </FormField>
          <FormField label="Компанія">
            <input name="company" className={inputClass} />
          </FormField>
          <FormField label="Тип клієнта">
            <select name="clientType" required value={clientType} onChange={(event) => setClientType(event.target.value)} className={selectClass}>
              <option value="">Оберіть тип клієнта</option>
              {Object.entries(clientTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Статус відносин">
            <select name="relationshipStatus" required value={relationshipStatus} onChange={(event) => setRelationshipStatus(event.target.value)} className={selectClass}>
              <option value="">Оберіть статус відносин</option>
              {Object.entries(relationshipStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </FormField>
          {clientType === "other" ? <OtherField name="clientTypeOther" label="Уточніть тип клієнта" /> : null}
          {relationshipStatus === "other" ? <OtherField name="relationshipStatusOther" label="Уточніть статус відносин" /> : null}
          <FormField label="Телефон" note="Використовуємо для пошуку наявного клієнта.">
            <input name="phone" value={contacts.phone} onChange={(event) => updateContact("phone", event.target.value)} placeholder="+380..." className={inputClass} />
          </FormField>
          <FormField label="Email">
            <input name="email" type="email" value={contacts.email} onChange={(event) => updateContact("email", event.target.value)} placeholder="office@example.com" className={inputClass} />
          </FormField>
          <FormField label="Telegram">
            <input name="telegram" value={contacts.telegram} onChange={(event) => updateContact("telegram", event.target.value)} placeholder="@username або chat id" className={inputClass} />
          </FormField>
          <FormField label="Viber">
            <input name="viber" value={contacts.viber} onChange={(event) => updateContact("viber", event.target.value)} placeholder="+380..." className={inputClass} />
          </FormField>
          <div className="grid gap-3 md:col-span-2">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={checkClient} disabled={isPending} className="h-11 rounded-[9px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815] disabled:cursor-not-allowed disabled:opacity-60">
                {isPending ? "Перевіряємо…" : "Перевірити клієнта"}
              </button>
              {lookupError ? <p className="text-sm font-bold text-red-700" role="alert">{lookupError}</p> : null}
            </div>
            <ClientMatchPanel candidates={candidates} loading={isPending} />
          </div>
        </div>
      </section>

      <section className="rounded-[10px] border border-[#E1D7C8] bg-white">
        <div className="border-b border-[#EEE6DC] px-4 py-3">
          <h2 className="text-base font-bold uppercase tracking-[0.14em] text-[#8A8176]">Заявка</h2>
        </div>
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <FormField label="Коротка назва проєкту" note="Необов’язкова внутрішня назва для швидкого розрізнення угод одного клієнта.">
              <input
                name="projectTitle"
                maxLength={220}
                placeholder="Наприклад: Ферми для складу в Києві"
                className={inputClass}
              />
            </FormField>
          </div>
          {!!owners.length && <FormField label="Відповідальний">
            <select name="owner" defaultValue="" className={selectClass}>
              <option value="">Не призначено</option>
              {owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </FormField>}
          <FormField label="Поточний статус">
            <select name="status" required defaultValue="" className={selectClass}>
              <option value="">Оберіть статус</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Пріоритет">
            <select name="priority" defaultValue="warm" className={selectClass}>
              {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Джерело" note="Звідки менеджер отримав саме цю заявку.">
            <select name="sourceKind" required value={sourceKind} onChange={(event) => setSourceKind(event.target.value)} className={selectClass}>
              <option value="">Оберіть джерело</option>
              {Object.entries(sourceKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Напрям" note="Визначає план продажів у Leeloo та групу у звітах.">
            <select
              name="productInterest"
              required
              value={productInterest}
              onChange={(event) => {
                setProductInterest(event.target.value);
                setProjectType("");
              }}
              className={selectClass}
            >
              <option value="">Оберіть напрям</option>
              {productDirectionOptions.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </FormField>
          {sourceKind === "other" ? <OtherField name="sourceKindOther" label="Уточніть джерело" /> : null}
          {productInterest === "Інше" ? <OtherField name="productInterestOther" label="Уточніть напрям" /> : null}
          <FormField label="Продукт / модель" note="Список залежить від вибраного напряму.">
            <select
              name="projectType"
              value={projectType}
              onChange={(event) => setProjectType(event.target.value)}
              disabled={!productInterest}
              className={selectClass}
            >
              <option value="">{productInterest ? "Не визначено" : "Спочатку оберіть напрям"}</option>
              {getProductModelOptions(productInterest).map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </FormField>
          {projectType === "Інше" ? <OtherField name="projectTypeOther" label="Уточніть продукт / модель" /> : null}
          <FormField label="Масштаб / кількість">
            <input name="scale" placeholder="Наприклад: 3 модулі або 300 м²" className={inputClass} />
          </FormField>
          <FormField label="Локація">
            <input name="location" placeholder="Місто, область або країна" className={inputClass} />
          </FormField>
          <FormField label="Строки">
            <input name="timeline" placeholder="Терміново, 1–3 місяці, пізніше" className={inputClass} />
          </FormField>
        </div>
      </section>

      <section className="rounded-[10px] border border-[#E1D7C8] bg-white p-4">
        <h2 className="text-base font-bold uppercase tracking-[0.14em] text-[#8A8176]">Фінанси</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Сума КП">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
              <input name="proposalAmount" type="number" min="0" step="0.01" placeholder="0.00" className={inputClass} />
              <select name="proposalCurrency" defaultValue="UAH" className={selectClass}>{Object.entries(currencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </div>
          </FormField>
          <FormField label="Сума виграної угоди">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
              <input name="wonAmount" type="number" min="0" step="0.01" placeholder="0.00" className={inputClass} />
              <select name="wonCurrency" defaultValue="UAH" className={selectClass}>{Object.entries(currencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </div>
          </FormField>
          <div className="md:col-span-2">
            <FormField label="Спецумови" note="Фіксуються окремо й поки не змінюють суму КП або виграної угоди.">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
                <input name="specialTermsValue" type="number" min="0" step="0.01" placeholder="0.00" className={inputClass} />
                <select name="specialTermsUnit" defaultValue="percent" className={selectClass}>{Object.entries(specialTermsUnitLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              </div>
            </FormField>
          </div>
        </div>
      </section>

      <section className="rounded-[10px] border border-[#E1D7C8] bg-white p-4">
        <FormField label="Перша нотатка">
          <textarea name="note" placeholder="Контекст, домовленості та наступний крок" className={textareaClass} />
        </FormField>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <Link href="/admin/leads" className="inline-flex h-14 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-6 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]">Скасувати</Link>
        <button type="submit" disabled={Boolean(candidates && candidates.length > 1)} className="h-14 rounded-[9px] bg-[#F2994A] px-6 text-lg font-bold text-[#25170B] transition hover:bg-[#de8232] disabled:cursor-not-allowed disabled:bg-[#D8CFC2] disabled:text-[#8A8176]">
          Створити заявку
        </button>
      </div>
    </form>
  );
}
