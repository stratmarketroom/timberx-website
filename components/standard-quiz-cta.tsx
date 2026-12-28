import type { ReactNode } from "react";
import Image from "next/image";
import { EstimateQuizModal } from "./lead-system/estimate-quiz";

type StandardQuizCtaProps = {
  copy?: { title: string; description: string; pointsTitle?: string; points: string[]; button: string };
  primaryAction?: ReactNode;
  preview?: ReactNode;
  sourceCta?: string;
  id?: string;
  className?: string;
};

export function StandardQuizCta({ id = "cta", className = "", copy, primaryAction, preview, sourceCta = "standard_cta_send_data" }: StandardQuizCtaProps) {
  const actions = (
    <div className={primaryAction ? "mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap" : "mt-8 flex flex-col gap-4 sm:flex-row sm:flex-wrap"}>
      {primaryAction}
      <EstimateQuizModal
        secondary={Boolean(primaryAction)}
        buttonLabel={copy?.button ?? "Надіслати дані на прорахунок"}
        sourceCta={sourceCta}
      />
    </div>
  );

  return (
    <section id={id} className={className}>
      <div className="relative overflow-hidden rounded-[30px] border border-[#F2994A]/16 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(28,30,33,0.97))] p-8 shadow-[0_34px_90px_rgba(0,0,0,0.24)] md:p-10 lg:p-12">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-75"
          style={{
            background:
              "radial-gradient(circle at top left, rgba(242,153,74,0.14), transparent 30%), linear-gradient(180deg, rgba(242,153,74,0.05) 0%, transparent 18%, rgba(255,255,255,0.025) 100%)",
          }}
        />
        <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0.0),rgba(242,153,74,0.42),rgba(242,153,74,0.0))]" />

        <div className="relative grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div className="max-w-3xl">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.28em] text-[#F2994A]">
              Розрахунок вартості проєкту
            </p>
            <h2 className="font-['Montserrat',_Arial,_sans-serif] text-3xl leading-tight text-white md:text-4xl">
              {copy?.title ?? "Отримайте попередній прорахунок вашого проєкту"}
            </h2>
            <p className={primaryAction ? "mt-4 max-w-3xl text-base leading-6 text-white/80 sm:text-lg sm:leading-8" : "mt-6 max-w-3xl text-lg leading-8 text-white/80"}>
              {copy?.description ?? "Дайте відповіді на 6 коротких питань і ми підготуємо релевантне рішення, строки реалізації та попередній прорахунок для вашого проєкту."}
            </p>

            {primaryAction && actions}
            {copy?.pointsTitle && <h3 className="mt-6 text-lg font-semibold text-white">{copy.pointsTitle}</h3>}
            <ul className={`${copy?.pointsTitle ? "mt-3 space-y-2" : "mt-8 space-y-4"} ${primaryAction ? "text-base leading-6 sm:text-lg sm:leading-8" : "text-lg leading-8"} text-white/82`}>
              {(copy?.points ?? [
                "6 коротких питань без зайвих дзвінків на старті",
                "релевантне рішення під тип вашого проєкту",
                "попередній прорахунок і розуміння строків реалізації",
              ]).map((point) => (
                <li key={point} className="flex gap-3">
                  <span className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-[#F2994A]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            {!primaryAction && actions}
          </div>

          {preview ?? (
            <div className={`relative mx-auto w-full max-w-[34rem] lg:justify-self-end ${primaryAction ? "hidden sm:block" : ""}`}>
              <div className="absolute inset-0 rounded-[28px] bg-[radial-gradient(circle,rgba(242,153,74,0.14)_0%,rgba(242,153,74,0.06)_28%,transparent_68%)] blur-[24px]" />
              <div className="relative overflow-hidden rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0.02))] p-3 shadow-[0_32px_80px_rgba(0,0,0,0.28)]">
                <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.46),rgba(242,153,74,0))]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(242,153,74,0.1),transparent_28%)]" />
                <div className="relative aspect-[4/5] overflow-hidden rounded-[18px] bg-[#ECE6DA]">
                  <Image
                    src="/images/cta/timberx-estimate-preview.png"
                    alt="Приклад попереднього прорахунку TimberX для девелоперського або модульного проєкту"
                    fill
                    className="object-cover"
                    sizes="(min-width: 1024px) 420px, 100vw"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
