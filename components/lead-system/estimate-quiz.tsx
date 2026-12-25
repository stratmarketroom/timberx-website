"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { usePathname } from "next/navigation";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  buildLeelooEntryUrl,
  pageDirection,
  isDirection,
  getLeadAttribution,
  resolveLeelooSiteEntryUrl,
} from "@/lib/lead-system/attribution";
import { normalizeProductDirection, productDirectionOptions } from "@/lib/product-catalog";

const scaleOptions = [
  "до 100 м²",
  "100–300 м²",
  "300–1000 м²",
  "1000+ м²",
  "ще не знаю",
];

const projectQuantityOptions = [
  "1–3",
  "3–10",
  "10–20",
  "20+",
  "ще не знаю",
];

const timelineOptions = [
  "терміново",
  "1–3 місяці",
  "3–6 місяців",
  "пізніше",
  "поки збираю інформацію",
];

type LeadResponse = {
  ok: boolean;
  error?: string;
  leadPublicId?: string;
};

type EstimateQuizContext = {
  projectTitle?: string;
  projectSlug?: string;
  projectCategory?: string;
  productInterest?: string;
  sourceCta?: string;
  leelooEntryUrl?: string;
};

function OptionGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/56">
        {label}
      </legend>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {options.map((option) => {
          const isSelected = option === value;

          return (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className={`min-h-11 rounded-[10px] border px-3 py-2 text-left text-sm font-semibold leading-5 transition ${
                isSelected
                  ? "border-[#F2994A] bg-[#F2994A] text-[#1B1D1F]"
                  : "border-white/12 bg-white/[0.045] text-white/78 hover:border-[#F2994A]/48 hover:bg-white/[0.075] hover:text-white"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function EstimateQuiz({
  projectTitle,
  projectSlug,
  projectCategory,
  productInterest: initialProductInterest,
  sourceCta = "estimate_quiz",
  leelooEntryUrl,
}: EstimateQuizContext) {
  const pathname = usePathname();
  const isProjectEstimate = Boolean(projectTitle);
  const useLeeloo = process.env.NEXT_PUBLIC_TRUSS_PILOT === "1";
  const direction = pageDirection(pathname);
  const [channel, setChannel] = useState<"telegram" | "email" | "">("");
  const retry = useRef<{ body: string; id: string } | null>(null);
  const [productInterest, setProductInterest] = useState(
    normalizeProductDirection(initialProductInterest) ??
      (useLeeloo && (direction !== "Інше" || isProjectEstimate) ? direction : ""),
  );
  const [scale, setScale] = useState(
    isProjectEstimate ? projectQuantityOptions[0] : scaleOptions[0],
  );
  const [timeline, setTimeline] = useState(timelineOptions[1]);
  const [location, setLocation] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [hasConsent, setHasConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [leadPublicId, setLeadPublicId] = useState("");
  const telegramHref = leelooEntryUrl ?? resolveLeelooSiteEntryUrl(pathname);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isDirection(productInterest)) {
      setStatus("error");
      setErrorMessage("Оберіть напрям, щоб ми передали запит відповідному спеціалісту.");
      return;
    }

    setStatus("submitting");
    setErrorMessage("");

    try {
      const attribution = getLeadAttribution();
      if (useLeeloo) {
        const details = {
          name, phone, hasConsent, productInterest, scale, location, timeline,
          channel, email: channel === "email" ? email.trim() : undefined,
          projectTitle, projectSlug, projectCategory,
          sourcePage: window.location.pathname, sourceCta, ...attribution,
        };
        const body = JSON.stringify(details);
        if (retry.current?.body !== body) retry.current = { body, id: crypto.randomUUID() };
        const response = await fetch("/api/leads/register/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...details, retryId: retry.current.id }),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error("Спробуйте надіслати запит ще раз.");
        if (channel === "telegram") {
          if (!/^https:\/\/t\.me\/TimberXAssistantBot\?start=[\w-]{1,64}$/.test(result.telegram)) {
            throw new Error("Не вдалося відкрити Telegram.");
          }
          window.location.assign(result.telegram);
          setStatus("idle");
          return;
        }
        if (!/^TX-\d+$/.test(result.leadPublicId)) throw new Error("Не отримано номер заявки.");
        setLeadPublicId(result.leadPublicId);
        setStatus("success");
        trackAnalyticsEvent("lead_success", { source_cta: sourceCta, product_interest: productInterest, channel });
        return;
      }
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email,
          hasConsent,
          productInterest,
          scale,
          location,
          timeline,
          projectTitle,
          projectSlug,
          projectCategory,
          projectType: projectTitle,
          sourcePage: window.location.pathname,
          sourceCta,
          ...attribution,
        }),
      });

      const result = (await response.json()) as LeadResponse;

      if (!response.ok || !result.ok || !result.leadPublicId) {
        throw new Error(result.error || "Не вдалося надіслати запит");
      }

      setLeadPublicId(result.leadPublicId);
      setStatus("success");
      trackAnalyticsEvent("lead_success", {
        lead_public_id: result.leadPublicId,
        source_cta: sourceCta,
        product_interest: productInterest,
        project_slug: projectSlug,
        project_category: projectCategory,
        is_project_estimate: isProjectEstimate,
      });
    } catch (error) {

      setErrorMessage(
        useLeeloo ? "Не вдалося підтвердити запит. Повторіть спробу або напишіть на sales@timberx.com.ua." : error instanceof Error
          ? error.message
          : "Не вдалося надіслати запит. Спробуйте ще раз.",
      );
      setStatus("error");
    }
  }

  if (useLeeloo && status === "success") {
    return (
      <div role="status" className="rounded-2xl border border-[#F2994A]/40 bg-[#F2994A]/10 p-6 text-white">
        <h3 className="text-xl font-bold">Дякуємо! Заявку {leadPublicId} зареєстровано.</h3>
        <p className="mt-3">Адреса для відповіді — {email.trim()}. Збережіть номер заявки на випадок, якщо лист не надійде.</p>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="rounded-[22px] border border-[#F2994A]/28 bg-[#F2994A]/10 p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
          Запит надіслано
        </p>
        <h3 className="mt-4 font-['Montserrat',_Arial,_sans-serif] text-2xl font-bold leading-tight text-white">
          Код запиту: {leadPublicId}
        </h3>
        <p className="mt-4 text-sm leading-7 text-white/76">
          Перейдіть у Telegram і натисніть <strong>Start</strong>. Код заявки та
          вибраний продукт передадуться автоматично, а розмова прив&apos;яжеться
          до заявки в CRM.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <a
            href={telegramHref}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => {
              event.currentTarget.href = buildLeelooEntryUrl({
                sourceCta: `${sourceCta}_success`,
                leadPublicId,
                productInterest,
                entryUrl: leelooEntryUrl,
              });
              trackAnalyticsEvent("telegram_click", {
                source_cta: `${sourceCta}_success`,
                lead_public_id: leadPublicId,
                placement: "quiz_success",
              });
            }}
            className="inline-flex min-h-12 items-center justify-center rounded-[10px] bg-[#F2994A] px-5 py-3 text-sm font-bold text-[#1B1D1F] transition hover:bg-[#de8232]"
          >
            Продовжити в Telegram
          </a>
          <a
            href="viber://chat?number=%2B380674121310"
            onClick={() =>
              trackAnalyticsEvent("viber_click", {
                source_cta: `${sourceCta}_success`,
                lead_public_id: leadPublicId,
                placement: "quiz_success",
              })
            }
            className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-white/18 px-5 py-3 text-sm font-bold text-white transition hover:border-[#F2994A]/48 hover:bg-white/[0.06]"
          >
            Написати у Viber
          </a>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {isProjectEstimate ? (
        <div className="rounded-[12px] border border-[#F2994A]/24 bg-[#F2994A]/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F2994A]">
            Обраний типовий проєкт
          </p>
          <p className="mt-2 text-base font-bold leading-6 text-white">
            {projectTitle}
          </p>
        </div>
      ) : (
        <OptionGroup
          label="Оберіть напрям"
          value={productInterest}
          options={productDirectionOptions}
          onChange={(value) => {
            setProductInterest(value);
            if (status === "error") {
              setStatus("idle");
              setErrorMessage("");
            }
          }}
        />
      )}
      <OptionGroup
        label={isProjectEstimate ? "Орієнтовна кількість" : "Орієнтовний масштаб"}
        value={scale}
        options={isProjectEstimate ? projectQuantityOptions : scaleOptions}
        onChange={setScale}
      />
      <OptionGroup
        label="Коли плануєте реалізацію?"
        value={timeline}
        options={timelineOptions}
        onChange={setTimeline}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/56">
            Локація проєкту
          </span>
          <input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Місто або область"
            className="mt-3 h-12 w-full rounded-[10px] border border-white/12 bg-white/[0.055] px-4 text-sm font-semibold text-white outline-none transition placeholder:text-white/34 focus:border-[#F2994A]/58"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/56">
            Ім&apos;я
          </span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Як до вас звертатися"
            className="mt-3 h-12 w-full rounded-[10px] border border-white/12 bg-white/[0.055] px-4 text-sm font-semibold text-white outline-none transition placeholder:text-white/34 focus:border-[#F2994A]/58"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/56">
            Телефон{useLeeloo ? " (необов’язково)" : ""}
          </span>
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required={!useLeeloo}
            placeholder="+380..."
            className="mt-3 h-12 w-full rounded-[10px] border border-white/12 bg-white/[0.055] px-4 text-sm font-semibold text-white outline-none transition placeholder:text-white/34 focus:border-[#F2994A]/58"
          />
        </label>
        {!useLeeloo && (
          <label className="block">
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/56">
              Email (необов&apos;язково)
            </span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="office@example.com"
              className="mt-3 h-12 w-full rounded-[10px] border border-white/12 bg-white/[0.055] px-4 text-sm font-semibold text-white outline-none transition placeholder:text-white/34 focus:border-[#F2994A]/58"
            />
          </label>
        )}
      </div>

      {useLeeloo && (
        <fieldset className="space-y-3" disabled={status === "submitting"}>
          <legend className="text-sm font-bold text-white">Як вам зручно отримати відповідь?</legend>
          <div className="grid grid-cols-2 gap-3">
            {(["telegram", "email"] as const).map(value => (
              <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 font-semibold text-white ${channel === value ? "border-[#F2994A] bg-[#F2994A]/10" : "border-white/25"}`}>
                <input type="radio" name="channel" required value={value} checked={channel === value}
                  className="accent-[#F2994A]" onChange={() => { setChannel(value); setStatus("idle"); }} />
                {value === "telegram" ? "Telegram" : "Email"}
              </label>
            ))}
          </div>
          {channel === "email" && (
            <label className="block text-sm font-semibold text-white">
              Email для відповіді
              <input type="email" autoComplete="email" required maxLength={254} value={email}
                onChange={event => setEmail(event.target.value)} placeholder="name@example.com"
                className="mt-2 h-12 w-full rounded-lg border border-white/25 bg-white/5 px-4 text-base text-white focus:border-[#F2994A]" />
            </label>
          )}
          {channel === "telegram" && <p className="text-sm text-white/80">У боті TimberX натисніть «Старт», щоб завершити звернення.</p>}
        </fieldset>
      )}
      <label className="flex items-start gap-3 rounded-[10px] border border-white/12 bg-white/[0.04] p-4 text-sm leading-6 text-white/72">
        <input
          type="checkbox"
          checked={hasConsent}
          onChange={(event) => setHasConsent(event.target.checked)}
          required
          className="mt-1 h-4 w-4 shrink-0 accent-[#F2994A]"
        />
        <span>
          Даю згоду на обробку персональних даних для підготовки відповіді на
          заявку та комунікації щодо проєкту.
          {useLeeloo && <> Погоджуюся з <a className="underline" target="_blank" rel="noopener noreferrer" href="https://go.timberx.com.ua/pp/000000000000000000000000?company_id=6b0eac6741c644c89afa4082&language=default_uk">умовами й політикою конфіденційності Leeloo</a>.</>}
        </span>
      </label>

      {status === "error" ? (
        <p className="rounded-[10px] border border-red-300/20 bg-red-400/10 px-4 py-3 text-sm leading-6 text-red-100">
          {errorMessage}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "submitting"}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-[10px] bg-[#F2994A] px-6 py-4 text-base font-bold text-[#1B1D1F] transition hover:bg-[#de8232] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {useLeeloo ? (status === "submitting" ? "Зачекайте…" : channel === "telegram" ? "Перейти в Telegram" : "Надіслати запит")
          : (status === "submitting" ? "Надсилаємо запит..." : "Надіслати запит")}
      </button>
    </form>
  );
}

export function EstimateQuizModal({
  buttonLabel = "Почати прорахунок",
  projectTitle,
  projectSlug,
  projectCategory,
  productInterest,
  sourceCta,
  leelooEntryUrl,
}: EstimateQuizContext & {
  buttonLabel?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const title = projectTitle
    ? `Дані для прорахунку «${projectTitle}»`
    : "Розкажіть коротко про ваш проєкт";
  const description = projectTitle
    ? "Вкажіть кількість, локацію та орієнтовні строки. Ми додамо назву проєкту до заявки."
    : "Відповіді допоможуть менеджеру швидше зорієнтуватися в задачі та повернутися до вас із предметною консультацією.";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          const eventParams = {
            cta_name: buttonLabel,
            source_cta: sourceCta ?? "estimate_quiz",
            project_slug: projectSlug,
            project_category: projectCategory,
            product_interest: productInterest,
          };

          trackAnalyticsEvent("cta_click", eventParams);
          trackAnalyticsEvent("lead_quiz_start", eventParams);
          setIsOpen(true);
        }}
        className="inline-flex w-full items-center justify-center rounded bg-[#F2994A] px-6 py-4 text-base font-semibold text-[#1B1D1F] transition hover:bg-[#de8232] sm:w-auto"
      >
        {buttonLabel}
      </button>

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#111315]/82 px-4 py-6 backdrop-blur-sm sm:py-10"
          role="dialog"
          aria-modal="true"
          aria-labelledby="estimate-quiz-title"
        >
          <button
            type="button"
            aria-label="Закрити форму розрахунку"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 cursor-default"
          />
          <div className="relative w-full max-w-[46rem] overflow-hidden rounded-[22px] border border-white/12 bg-[#1B1D1F] p-5 shadow-[0_34px_100px_rgba(0,0,0,0.5)] sm:p-7">
            <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.55),rgba(242,153,74,0))]" />
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Закрити"
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[10px] border border-white/12 bg-white/[0.055] text-xl leading-none text-white/72 transition hover:border-[#F2994A]/48 hover:text-[#F2994A]"
            >
              ×
            </button>
            <div className="mb-6 pr-12">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
                Розрахунок вартості
              </p>
              <h3
                id="estimate-quiz-title"
                className="mt-3 font-['Montserrat',_Arial,_sans-serif] text-2xl font-bold leading-tight text-white sm:text-3xl"
              >
                {title}
              </h3>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-white/68">
                {description}
              </p>
            </div>
            <EstimateQuiz
              projectTitle={projectTitle}
              projectSlug={projectSlug}
              projectCategory={projectCategory}
              productInterest={productInterest}
              sourceCta={sourceCta}
              leelooEntryUrl={leelooEntryUrl}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
