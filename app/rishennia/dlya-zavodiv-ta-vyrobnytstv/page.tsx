import { WorkGallery } from "./work-gallery";
import type { Metadata } from "next";
import { type factoryDirectCtas, leelooSiteEntryUrl } from "@/lib/lead-system/attribution";
import { ProjectContact } from "@/components/lead-system/project-contact";
import Image from "next/image";
import Link from "next/link";

import { LineIcon } from "@/components/home-visuals";

import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { StandardQuizCta } from "@/components/standard-quiz-cta";
import { StructuredData } from "@/components/structured-data";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildServiceSchema,
} from "@/lib/schema";
import { getSeoRobots } from "@/lib/seo-pages";

const headingClass = "font-['Montserrat',_Arial,_sans-serif] font-bold";
const bodyClass = "font-['Inter',_Arial,_sans-serif]";

function TimberXWord() {
  return (
    <>
      Timber<span className="font-bold text-[#F2994A]">X</span>
    </>
  );
}

function brandifyTimberX(text: string) {
  const parts = text.split("TimberX");
  return parts.map((part, index) => (
    <span key={`${part}-${index}`}>
      {part}
      {index < parts.length - 1 ? <TimberXWord /> : null}
    </span>
  ));
}

const challengeItems = [
  {
    title: "Обробити ваш брус",
    text: "Наріжемо заготовки під заданим кутом, відфрезеруємо пази або просвердлимо отвори під кріплення.",
    href: "/kleyeni-konstruktsii/#production"
  },
  {
    title: "Замовити клеєний брус",
    text: "На власному заводі виготовимо прямі або гнутоклеєні балки за вашими кресленнями. Переріз і геометрію погодимо до запуску.",
    href: "/kleyeni-konstruktsii/"
  },
  {
    title: "Виготовити партію деталей",
    text: "За специфікацією підготуємо однакові деталі або комплект різних елементів для складання на вашому виробництві.",
    href: "/technologies/"
  },
  {
    title: "Перекрити цех або склад",
    text: "Для нової покрівлі чи реконструкції розрахуємо дерев’яні ферми на металозубчастих пластинах і передамо схеми монтажу.",
    href: "/derevyani-fermy-mzp/"
  }
];

const solutionCards = [
  {
    title: "Креслення та допуски",
    text: "Перевіримо перерізи, довжини, розміри пазів і розташування отворів. Погодимо допустимі відхилення."
  },
  {
    title: "Програма обробки",
    text: "Для однакових деталей у партії використовуємо ту саму програму на верстаті Hundegger."
  },
  {
    title: "Комплектація партії",
    text: "Перевіримо розміри, промаркуємо деталі й звіримо кількість за кожною позицією специфікації."
  }
];

const benefits = [
  {
    title: "Вартість обробки",
    text: "Для вашого бруса розрахуємо тільки погоджені операції. Якщо матеріал постачаємо ми, врахуємо його вартість."
  },
  {
    title: "Перша та наступні партії",
    text: "Вкажіть кількість деталей кожного типу й потрібні дати. Погодимо обсяг першої партії та графік наступних відвантажень."
  },
  {
    title: "Доставка й монтаж",
    text: "Доставку розраховуємо окремо. Конструкції монтуєте ви або ваш підрядник. За потреби надамо шефмонтаж."
  }
];

const specs = [
  ["ЧПУ-обладнання", "Hundegger"],
  ["Стіновий клеєний брус", "Переріз 240 × 230 мм, довжина до 13 м"],
  ["Гнутоклеєні конструкції", "Радіус за проєктом"],
  ["Точність виготовлення", "1–2 мм залежно від операції"],
  ["Матеріал", "TimberX або замовника"],
  ["Робочі креслення та 3D-моделі", "cadwork"],
  ["Розрахунок ферм", "MiTek Pamir"],
  ["Проліт ферм", "До 30 м за результатами розрахунку"],
];

const processSteps = [
  {
    icon: "request",
    title: "Запит та розрахунок",
    description: "Отримуємо вихідні дані, визначаємо обсяг робіт і готуємо попередню пропозицію зі строками та вартістю."
  },
  {
    icon: "contractor",
    title: "Підписання договору",
    description: "Погоджуємо специфікацію, фіксуємо вартість, порядок оплати та строки виконання замовлення."
  },
  {
    icon: "factory",
    title: "Виробництво",
    description: "Виготовляємо конструкції на заводі, контролюємо якість, маркуємо елементи та перевіряємо комплектність."
  },
  {
    icon: "delivery",
    title: "Постачання та шефмонтаж",
    description: "Організовуємо доставку та за потреби надаємо шефмонтаж. Фізичний монтаж виконує замовник або його підрядник."
  }
] as const;

const materialOptions = [
  [
    "Ваш матеріал",
    "Ви передаєте заготовки. До відправлення узгодимо їхні розміри, кількість і вимоги до деревини.",
    "hundegger-line.jpg"
  ],
  [
    "Матеріал TimberX",
    "Виготовимо клеєний брус або закупимо погоджений матеріал і підготуємо деталі для складання.",
    "timber-stack.jpg"
  ]
];

const faqItems = [
  {
    question: "Чи можна замовити тільки свердління або фрезерування?",
    answer: "Так. Наприклад, ви можете передати вже нарізані заготовки й замовити тільки отвори під кріплення або пази. Позначте на кресленні, які операції потрібно виконати."
  },
  {
    question: "Як підготувати свій матеріал до відправлення?",
    answer: "Спочатку надішліть опис деревини, фактичні розміри та кількість заготовок. Звіримо їх із кресленням готової деталі й погодимо вимоги до матеріалу перед відправленням."
  },
  {
    question: "Які дані потрібні для розрахунку партії?",
    answer: "Додайте креслення з розмірами та допусками, кількість деталей кожного типу, матеріал і перелік операцій. Якщо маєте лише ескіз, надішліть його з основними розмірами. Уточнимо, чого бракує для розрахунку."
  },
  {
    question: "Чи можна передати TimberX частину замовлень у період пікового завантаження?",
    answer: "Так. Надішліть перелік операцій, обсяг партії та потрібну дату відвантаження. Перевіримо завантаження обладнання й підтвердимо, який обсяг можемо виконати у ваші строки."
  },
  {
    question: "Чи виготовляєте комплектуючі для складання на нашому підприємстві?",
    answer: "Так. За вашими кресленнями підготуємо деталі з потрібними пазами й отворами, промаркуємо їх і згрупуємо за специфікацією. Ви отримаєте комплект для складання у своєму цеху."
  },
  {
    question: "Чи можна повторити замовлення за попереднім кресленням?",
    answer: "Так. Вкажіть попереднє замовлення, актуальну версію креслення, нову кількість і бажану дату. Перед запуском звіримо зміни та погодимо строки."
  },
  {
    question: "Чи є мінімальний обсяг партії?",
    answer: "Розглядаємо разові та серійні замовлення. Можливість виготовлення конкретної кількості перевіримо за кресленнями й переліком операцій."
  },
  {
    question: "Коли отримаємо розрахунок ферм для цеху?",
    answer: "Модель ферм і попередній розрахунок вартості підготуємо протягом 24 годин після отримання необхідних вихідних даних. Строк розрахунку обробки бруса уточнимо після перегляду креслень."
  },
  {
    question: "Чи постачаєте деталі підприємствам у ЄС?",
    answer: "Так. Вкажіть країну й місто постачання, потрібну документацію та технічні вимоги. До укладення договору погодимо комплектацію й умови доставки."
  }
];

const heroTrust = [
  {
    icon: "shield",
    value: "1000+",
    label: "Реалізованих проєктів у різних напрямах"
  },
  {
    icon: "factory",
    value: "20 років",
    label: "Досвіду у виробництві дерев’яних конструкцій"
  },
  {
    icon: "globe",
    value: "Україна та ЄС",
    label: "Географія роботи"
  }
] as const;

const guarantees = [
  "Вимоги до матеріалу й допуски погоджуємо до запуску партії.",
  "Вартість і строки фіксуємо в договорі.",
  "Перевіряємо геометрію деталей за робочими кресленнями.",
  "Передаємо специфікацію для приймання замовлення."
];

const copy = {
  breadcrumbLabel: "Для заводів та виробництв",
  heroEyebrow: "ДЛЯ ЗАВОДІВ ТА ВИРОБНИЦТВ",
  heroTitle: "Виробничий субпідряд для підприємств",
  metadataTitle: "Виробничий субпідряд у деревообробці | TimberX",
  metadataDescription: "Виготовлення дерев’яних конструкцій і комплектуючих для підприємств. Власне виробництво клеєного бруса, ЧПУ-обробка, разові та серійні замовлення.",
  canonical: "/rishennia/dlya-zavodiv-ta-vyrobnytstv/"
};

const quizCopy = {
  title: "Отримайте розрахунок вартості виробництва",
  description: "Надішліть креслення або специфікацію. Вкажіть необхідні операції, кількість деталей, матеріал і бажані строки. Для регулярних замовлень зазначте орієнтовні обсяги та періодичність постачання.",
  pointsTitle: "Що ви отримаєте",
  points: [
    "Перелік операцій і попередню вартість робіт.",
    "Вартість матеріалу, якщо замовляєте його у нас.",
    "Орієнтовний строк виробництва й графік відвантаження."
  ],
  button: "Заповнити коротку анкету"
};

const contactLabel = "Надіслати креслення";
const contactStyle = "inline-flex items-center justify-center rounded-[10px] bg-[#F2994A] px-6 py-4 text-base font-semibold text-[#1B1D1F] shadow-[0_18px_36px_rgba(242,153,74,0.28)] transition hover:-translate-y-0.5 hover:bg-[#de8232]";
const heroImage = "/images/production/hundegger-hero.webp";

export const metadata: Metadata = {
  title: copy.metadataTitle,
  description: copy.metadataDescription,
  alternates: { canonical: copy.canonical },
  robots: getSeoRobots(copy.canonical),
  twitter: {
    card: "summary_large_image",
    title: copy.metadataTitle,
    description: copy.metadataDescription,
    images: [heroImage],
  },
  openGraph: {
    type: "website",
    siteName: "TimberX",
    locale: "uk_UA",
    title: copy.metadataTitle,
    description: copy.metadataDescription,
    url: copy.canonical,
    images: [heroImage],
  },
};

export default function FactoryServicesPage() {
  const previewWithoutCrm = process.env.NODE_ENV === "development" &&
    (process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" ||
      process.env.TIMBERX_QUIZ_CONFIRM !== "1");

  const projectAction = (sourceCta: typeof factoryDirectCtas[number]) => previewWithoutCrm ? (
    <a className={contactStyle} href={leelooSiteEntryUrl} data-general-contact={sourceCta} target="_blank" rel="noreferrer">
      {contactLabel}
    </a>
  ) : (
    <ProjectContact sourceCta={sourceCta} className={contactStyle}>
      {contactLabel}
    </ProjectContact>
  );

  return (
    <>
      <StructuredData
        data={[
          buildBreadcrumbSchema([
            { name: "Головна", path: "/" },
            { name: "Рішення", path: "/#solutions" },
            { name: copy.breadcrumbLabel, path: copy.canonical },
          ]),
          {
            ...buildServiceSchema({
              name: copy.heroTitle,
              description: copy.metadataDescription,
              path: copy.canonical,
              image: {
                src: heroImage,
                alt: copy.heroTitle,
              },
              serviceType: "Виробничий субпідряд і ЧПУ-обробка клеєного бруса",
              audience: ["Заводи", "Виробничі підприємства"],
            }),
            areaServed: ["Україна", "Європейський Союз"],
          },
          buildFaqSchema(faqItems),
        ]}
      />
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(242,153,74,0.08),transparent_30%),linear-gradient(180deg,#ffffff_0%,#f8f9fa_100%)] text-[#1B1D1F]">
      <main className="w-full [overflow-wrap:anywhere] pb-14 md:pb-16 lg:pb-20">
        <section className="relative w-full overflow-hidden border-y border-white/10 bg-[#1B1D1F] shadow-[0_28px_78px_rgba(0,0,0,0.28)]">
          <div className="relative z-20">
            <SiteHeader />
          </div>

          <div className="absolute inset-0">
            <Image
              src={heroImage}
              alt="Верстат Hundegger на виробництві TimberX"
              fill
              priority
              className="object-cover object-[56%_center]"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-[#1B1D1F]/50 lg:bg-[#1B1D1F]/25" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,19,21,0.92)_0%,rgba(18,19,21,0.8)_32%,rgba(18,19,21,0.32)_64%,rgba(18,19,21,0.1)_100%)]" />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,18,20,0.12),rgba(17,18,20,0.24)_38%,rgba(17,18,20,0.58)_100%)]" />
          </div>

          <div className="relative z-10">
            <div className="mx-auto w-full max-w-[88rem] px-4 pb-12 pt-8 md:px-6 md:pb-16 md:pt-10 lg:px-6 lg:pb-20 lg:pt-12">
            <div className="-translate-y-3 md:-translate-y-4">
            <nav className={`${bodyClass} mb-4 hidden flex-wrap items-center gap-2 text-sm text-white/66 sm:flex`}>
              <Link href="/" className="transition hover:text-white">
                Головна
              </Link>
              <span>/</span>
              <Link href="/#solutions" className="transition hover:text-white">
                Рішення
              </Link>
              <span>/</span>
              <span className="text-white">{copy.breadcrumbLabel}</span>
            </nav>

            <p className="mb-3 text-xs font-semibold tracking-[0.18em] text-[#F2994A]">
              {copy.heroEyebrow}
            </p>
            <h1 className={`${headingClass} max-w-[24ch] text-balance text-[clamp(1.65rem,8.2vw,3rem)] leading-[1.07] text-white md:text-[3.4rem] lg:text-[3.85rem] xl:text-[4.2rem]`}>
              {copy.heroTitle}
            </h1>
            <p className={`${bodyClass} mt-4 max-w-[40rem] text-base leading-6 text-white/90 md:text-lg`}>
              Проєктуємо та виготовляємо дерев’яні конструкції, клеєний брус і комплектуючі за вашою документацією. Виконуємо окремі технологічні операції та серійні замовлення.
            </p>
            <div className="mt-5 border-l-[3px] border-[#F2994A] pl-4 sm:mt-6">
              <strong className={`${headingClass} block text-[clamp(1.375rem,6.6vw,2.25rem)] leading-tight text-[#F2994A]`}>
                До 200 м³ на місяць
              </strong>
              <p className="mt-1 text-sm leading-5 text-white/90 sm:text-base">
                Виробнича потужність напряму клеєних конструкцій
              </p>
            </div>
            <div className="mt-6 flex flex-col text-center gap-4 sm:flex-row sm:flex-wrap">
              {projectAction("factory_hero")}
              <Link
                href="#projects"
                className="inline-flex items-center justify-center rounded-[10px] border border-white/20 bg-[rgba(255,255,255,0.04)] px-6 py-4 text-base font-semibold text-white transition hover:border-white/40 hover:bg-white/8"
              >
                Реалізовані роботи
              </Link>
            </div>
            </div>

            <div className="mt-7 grid max-w-[56rem] grid-cols-1 sm:grid-cols-3 gap-3 border-t border-white/10 pt-6 sm:mt-10 sm:gap-4 sm:pt-8">
              {heroTrust.map((item) => (
                <div key={item.label} className="grid grid-cols-[4rem_1fr] sm:block px-1 py-1 sm:py-2">
                  <div className="row-span-2 relative mb-3 flex h-[3.4rem] w-[3.4rem] items-center justify-center rounded-[16px] border border-[#F2994A]/38 bg-[linear-gradient(180deg,rgba(242,153,74,0.18),rgba(242,153,74,0.08))] text-[#F2994A] shadow-[0_18px_34px_rgba(242,153,74,0.1)] sm:mb-4 sm:h-[4.25rem] sm:w-[4.25rem] sm:rounded-[18px]">
                    <div className="absolute inset-[5px] rounded-[11px] border border-[#F2994A]/18 sm:inset-[6px] sm:rounded-[13px]" />
                    <LineIcon name={item.icon} className="relative h-6 w-6 sm:h-8 sm:w-8" />
                  </div>
                  <p className="text-[1.05rem] leading-none font-medium text-[#F2994A] sm:text-[1.35rem] md:text-[1.7rem]">
                    {item.value}
                  </p>
                  <p className="mt-2 text-[0.78rem] leading-5 text-white/80 sm:mt-3 sm:text-sm sm:leading-6">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-[88rem] px-4 pt-14 md:px-6 md:pt-16 lg:px-6 lg:pt-20">
        <section className="space-y-5 sm:space-y-8">
          <div className="border-b border-[#F0F0F0] pb-5 sm:pb-10 lg:pb-6 sm:pb-12">
            <div className="grid gap-3 sm:gap-8 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Завдання</p>
                <h2 className={`${headingClass} mt-3 text-3xl leading-tight text-[#1B1D1F] sm:text-4xl lg:text-[3.25rem]`}>
                  Що можна передати на субпідряд
                </h2>
              </div>
              <p className={`${bodyClass} max-w-3xl text-base leading-6 sm:text-lg sm:leading-8 text-[#4f4f4f] lg:justify-self-end lg:text-xl lg:leading-9`}>
                Збільшуйте обсяг виробництва без закупівлі нового обладнання. Передайте TimberX окремі операції, виготовлення комплектуючих або випуск готових конструкцій.

              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:gap-5 md:grid-cols-2 lg:gap-6">
            {challengeItems.map((item, itemIndex) => (
              <Link href={item.href}
                key={item.title}
                className="group relative sm:min-h-[15rem] overflow-hidden rounded-[1.45rem] border border-[#E5E7EB] bg-white p-4 sm:p-6 shadow-[0_16px_40px_rgba(27,29,31,0.055)] transition duration-200 hover:-translate-y-1 hover:border-[#F2994A]/34 hover:shadow-[0_24px_58px_rgba(27,29,31,0.09)] sm:p-7"
              >
                <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.42),rgba(242,153,74,0))]" />
                <div className="mb-3 flex h-9 w-9 sm:mb-6 sm:h-12 sm:w-12 items-center justify-center rounded-[16px] border border-[#F2994A]/34 bg-[linear-gradient(180deg,rgba(242,153,74,0.16),rgba(242,153,74,0.06))] text-sm font-semibold text-[#F2994A] shadow-[0_14px_28px_rgba(242,153,74,0.1)]">
                  {String(itemIndex + 1).padStart(2, "0")}
                </div>
                <h3 className={`${headingClass} text-xl leading-[1.12] text-[#1B1D1F] sm:text-[1.75rem] xl:text-[1.9rem]`}>{item.title}</h3>
                <p className={`${bodyClass} mt-2 text-base leading-6 sm:mt-4 sm:leading-8 text-[#626262]`}>{item.text}</p>
                <span aria-hidden="true" className="absolute top-5 right-5 text-2xl text-[#945014] transition-transform group-hover:translate-x-1">→</span>
              </Link>
            ))}
          </div>
        </section>

        <section id="solutions" className="relative mt-10 sm:mt-16 overflow-hidden rounded-[2rem] border border-[#f2994a]/16 bg-[#1B1D1F] p-4 sm:p-7 shadow-[0_34px_90px_rgba(0,0,0,0.22)] sm:p-9 lg:mt-24 lg:p-10">
          <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.55),rgba(242,153,74,0))]" />
          <div className="absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[#f2994a]/12 blur-3xl" />
          <div className="relative">
          <div className="grid gap-3 sm:gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Рішення</p>
              <h2 className={`${headingClass} mt-3 text-balance text-[clamp(1.375rem,6.6vw,1.875rem)] leading-tight text-white sm:text-4xl`}>
                Від окремої операції до серійного виробництва

              </h2>
            </div>
            <p className={`${bodyClass} max-w-2xl text-base leading-6 sm:leading-8 text-[#d0d0d0] lg:justify-self-end`}>
              Починаємо з креслення деталі та кількості заготовок. Узгоджуємо, хто постачає матеріал і в якому вигляді ви приймете готову партію.
              <br />
              <Link href="/rishennia/dlya-budivelnykh-kompaniy/" className="mt-3 inline-block font-semibold text-[#ffab61] hover:underline">Комплектація об’єктів для будівельних компаній →</Link>

            </p>
          </div>
          <div className="mt-5 sm:mt-10 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0.08),rgba(242,153,74,0.55),rgba(242,153,74,0.08))]" />
          <div className="mt-5 sm:mt-9 grid gap-6 lg:grid-cols-[minmax(0,1.22fr)_minmax(320px,0.78fr)] lg:items-stretch">
            <article>
              <ul className="space-y-3 sm:space-y-5">
                {solutionCards.map((card, index) => (
                  <li key={card.title} className="flex items-start gap-2 sm:gap-4 border-b border-white/8 pb-3 sm:pb-5 last:border-b-0 last:pb-0">
                    <div className="relative mt-0.5 flex h-8 w-8 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#F2994A]/42 bg-[linear-gradient(180deg,rgba(242,153,74,0.22),rgba(242,153,74,0.08))] text-[#F2994A] shadow-[0_14px_30px_rgba(242,153,74,0.12)]">
                      <div className="absolute inset-[5px] rounded-[10px] border border-[#F2994A]/18" />
                      <span className="relative text-sm font-semibold">{index + 1}</span>
                    </div>
                    <div>
                      <h3 className={`${headingClass} text-lg leading-tight sm:text-2xl text-white`}>{card.title}</h3>
                      <p className={`${bodyClass} mt-2 text-base leading-6 sm:leading-7 text-[#d0d0d0]`}>{card.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </article>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {materialOptions.map(([title, text, file]) => (
                <article key={title} className="relative flex flex-col justify-end overflow-hidden rounded-2xl bg-black p-5 pt-14">
                  <Image src={`/images/production/${file}`} alt="" fill sizes="(min-width: 640px) 40vw, 100vw" className="object-cover opacity-60" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
                  <h3 className={`${headingClass} relative text-xl text-white`}>{title}</h3>
                  <p className="relative mt-2 leading-6 text-white">{text}</p>
                </article>
              ))}
            </div>
          </div>
          <div className="mt-5 flex justify-center sm:mt-8">
            {projectAction("factory_materials")}
          </div>
          </div>
        </section>

        <section id="economics" className="relative mt-6 sm:mt-16 border-y border-[#F0F0F0] px-1 py-5 sm:py-14 sm:px-4 lg:mt-24 lg:px-6 lg:py-20">
          <div className="border-b border-[#F0F0F0] pb-6 sm:pb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Вартість і строки</p>
            <h2 className={`${headingClass} mt-3 w-full text-balance text-[clamp(1.375rem,6.6vw,1.875rem)] leading-tight text-[#1B1D1F] sm:text-4xl lg:text-[3.2rem]`}>
              Як розраховуємо замовлення
            </h2>
            <div className="mt-4 grid gap-4 sm:mt-8 sm:gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(28rem,0.72fr)] lg:items-stretch lg:gap-16">
              <div className="self-center">
                <dl className="grid gap-3 sm:grid-cols-2 sm:gap-6">
                  {[
                    ["Одна операція", "Розміри й кількість заготовок, тип обробки та складність вузлів"],
                    ["Партія деталей", "Перелік позицій, обсяг матеріалу та комплектація кожної поставки"],
                  ].map(([duration, product]) => (
                    <div key={product} className="flex flex-col border-l-[3px] border-[#F2994A] pl-4">
                      <dt className="mt-1 text-base leading-6 text-[#4f4f4f]">{product}</dt>
                      <dd className={`${headingClass} order-first text-2xl leading-tight xl:text-[1.7rem]`}>{duration}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 leading-6 text-[#595959]">
                  Строк обробки вашого матеріалу визначаємо після перевірки креслень та узгодження дати отримання заготовок.
                </p>
              </div>
              <Link
                href="/technologies/"
                aria-label="Переглянути виробництво TimberX"
                className="group relative flex min-h-[12.2rem] items-center overflow-hidden rounded-[14px] border border-[#F2994A]/36 bg-[#202124] px-4 py-4 shadow-[0_18px_42px_rgba(27,29,31,0.22),0_0_28px_rgba(242,153,74,0.08)] transition duration-300 hover:-translate-y-1.5 hover:border-[#F2994A]/74 hover:shadow-[0_30px_64px_rgba(27,29,31,0.32),0_0_42px_rgba(242,153,74,0.18)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F2994A] lg:justify-self-end lg:px-7"
              >
                <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(242,153,74,0.16),rgba(255,255,255,0.035)_48%,rgba(242,153,74,0.1))] transition duration-300 group-hover:opacity-100" />
                <div className="absolute -right-14 -top-20 h-48 w-48 rounded-full bg-[#F2994A]/18 blur-3xl transition duration-300 group-hover:bg-[#F2994A]/26" />
                <div className="absolute inset-x-4 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.46),rgba(242,153,74,0))]" />
                <div className="relative flex w-full items-center justify-between gap-6">
                  <div>
                    <p className="text-[10px] font-normal uppercase tracking-[0.28em] text-[#F2994A]">Типовий строк виробництва</p>
                    <p className={`${headingClass} mt-2 text-2xl leading-tight text-white sm:text-4xl`}>
                      7–14 робочих днів
                    </p>
                    <p className={`${bodyClass} mt-2 max-w-[20rem] text-sm leading-5 text-white/80`}>
                      Для клеєного бруса та покрівельних ферм після погодження проєкту й комплектації.
                    </p>
                    <p className="mt-3 border-t border-white/15 pt-3 text-lg font-bold text-white">Довгострокова виробнича кооперація</p>
                    <p className="mt-1 max-w-[20rem] text-sm leading-5 text-white/80">Можемо регулярно виготовляти комплектуючі для вашого підприємства за погодженими кресленнями та специфікаціями. Узгодимо обсяги, періодичність виробництва й графік постачання.</p>
                    <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#F2994A] transition duration-300 group-hover:text-white">
                      Переглянути виробництво
                      <span className="transition duration-300 group-hover:translate-x-1">→</span>
                    </p>
                  </div>
                </div>
              </Link>
            </div>
          </div>
          <div className="grid gap-2 pt-1 sm:gap-12 sm:pt-12 lg:grid-cols-[1.15fr_1fr] lg:gap-10 xl:gap-16">
            <div>
              <div className="mt-2 divide-y divide-[#F0F0F0]">
                {benefits.map((item, itemIndex) => (

                  <article key={item.title} className="grid grid-cols-[2rem_1fr] gap-2 py-3 sm:gap-5 sm:py-7 sm:first:pt-7 sm:grid-cols-[5rem_minmax(0,1fr)] lg:py-8 lg:first:pt-6">
                    <p className="font-['Montserrat',_Arial,_sans-serif] text-xl font-medium leading-none text-[#97501b] sm:text-5xl">
                      {String(itemIndex + 1).padStart(2, "0")}
                    </p>
                    <div>
                      <h3 className={`${headingClass} text-lg font-bold leading-tight text-[#1B1D1F] sm:text-[1.8rem]`}>
                        {item.title}
                      </h3>
                      <p className={`${bodyClass} mt-1.5 sm:mt-3 max-w-4xl text-base leading-6 sm:leading-8 text-[#626262] lg:text-lg`}>
                        {brandifyTimberX(item.text)}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <aside className="border-t border-[#F0F0F0] pt-5 sm:pt-10 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-8 xl:pl-12">
              <h3 className={`${headingClass} text-lg font-bold leading-tight text-[#1B1D1F] sm:text-[1.8rem]`}>
                Технічні можливості виробництва
              </h3>
              <div className="mt-3 sm:mt-5 divide-y divide-[#F0F0F0] border-y border-[#F0F0F0]">
                {specs.map(([key, value]) => (
                  <div key={key} className="py-2 sm:grid sm:grid-cols-2 sm:items-baseline sm:gap-4 sm:py-3">
                    <p className="text-sm font-semibold text-[#934f15]">{key}</p>
                    <p className={`${bodyClass} text-base leading-6 text-[#4f4f4f]`}>{value}</p>
                  </div>
                ))}
              </div>
            </aside>
          </div>
          <div className="mt-6 flex justify-center sm:mt-10">
            {projectAction("factory_economics")}
          </div>
        </section>

        <section id="projects" className="scroll-mt-24 rounded-[2rem] bg-[#1B1D1F] p-4 py-7 sm:p-9 lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:p-10">
          <h2 className={`${headingClass} text-2xl leading-tight text-white sm:text-4xl lg:text-[2.6rem]`}>
            Реалізовані роботи
          </h2>
          <div className="lg:col-span-2 lg:row-start-2">
            <WorkGallery />
          </div>
          <div className="mt-6 border-t border-white/15 pt-5 text-center lg:col-start-2 lg:row-start-1 lg:mt-0 lg:border-0 lg:pt-0">
            <Link href="/technologies/" className="inline-block py-2 font-semibold text-[#F2994A] hover:underline">
              Технології та обладнання →
            </Link>
          </div>
        </section>

        <section id="guarantees" className="mt-10 grid scroll-mt-20 gap-4 sm:mt-16 sm:gap-8 lg:mt-20 lg:grid-cols-[0.86fr_1.14fr] lg:items-center lg:gap-x-16 lg:gap-y-6 xl:gap-x-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#a95613]">ГАРАНТІЇ</p>
            <h2 className={`${headingClass} mt-4 text-3xl leading-tight text-[#1B1D1F] sm:text-4xl lg:text-balance xl:text-[2.6rem]`}>
              За що відповідає TimberX
            </h2>
            <p className="mt-5 max-w-4xl text-base leading-6 text-[#4f4f4f] sm:text-lg sm:leading-8 lg:mt-3">TimberX відповідає за погоджений обсяг проєктування, якість виготовлення та комплектність поставки.</p>
          </div>
          <ul className={`${bodyClass} space-y-3 py-2 text-base leading-6 text-[#4f4f4f] sm:space-y-5 sm:text-lg sm:leading-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-0 lg:divide-y lg:divide-[#ddd] lg:border-y lg:border-[#ddd] lg:py-0 lg:text-[#28292b]`}>
            {guarantees.map((item) => (
              <li key={item} className="flex items-start gap-3 lg:items-center lg:gap-5 lg:py-5 xl:py-6">
                <span aria-hidden="true" className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-[#F2994A] lg:hidden" />
                <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-[#fff0e2] text-[#9b4a0b] lg:grid">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
                </span>
                {item}
              </li>
            ))}
          </ul>
          <article className="flex items-center gap-4 rounded-[14px] border border-[#F2994A]/30 bg-[linear-gradient(120deg,#403329,#202124_65%)] p-5 shadow-[0_12px_30px_rgba(27,29,31,0.14)] sm:gap-6 sm:p-7 lg:col-start-1 lg:row-start-2">
            <LineIcon name="shield" className="h-12 w-12 shrink-0 text-[#F2994A] sm:h-16 sm:w-16" />
            <h3 className={`${headingClass} text-lg leading-tight text-white sm:text-xl`}>
              <span className="mb-1 block text-3xl text-[#F2994A] sm:text-4xl">5 років</span>
              гарантії на клеєний брус
            </h3>
          </article>
        </section>

        <section className="mt-10 sm:mt-16 space-y-6 sm:space-y-10 border-y border-[#F0F0F0] py-7 sm:py-12 lg:mt-24 lg:py-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">ВІД ЗАПИТУ ДО ПОСТАЧАННЯ</p>
            <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-start">
              <h2 className={`${headingClass} text-3xl leading-tight text-[#1B1D1F] sm:text-4xl`}>Процес співпраці</h2>
              <p className={`${bodyClass} max-w-3xl text-base leading-6 sm:text-lg sm:leading-8 text-[#626262] lg:justify-self-end`}>
              Від першого запиту до постачання готових конструкцій TimberX супроводжує проєкт на кожному етапі.

              </p>
            </div>
          </div>

          <div className="relative">
            <div className="absolute bottom-0 left-6 top-0 w-px bg-[linear-gradient(180deg,rgba(242,153,74,0.08),rgba(242,153,74,0.36),rgba(242,153,74,0.08))] md:hidden" />
            <div className="absolute left-0 right-0 top-6 hidden h-px bg-[linear-gradient(90deg,rgba(242,153,74,0.08),rgba(242,153,74,0.42),rgba(242,153,74,0.08))] lg:block" />
            <div className="grid gap-5 sm:gap-9 md:grid-cols-2 lg:grid-cols-4 lg:gap-7">
              {processSteps.map((step, index) => (
                <div key={step.title} className="relative pl-16 md:pl-0">
                  <div className="absolute left-0 top-0 flex h-12 w-12 items-center justify-center rounded-[16px] border border-[#F2994A]/42 bg-[linear-gradient(180deg,rgba(242,153,74,0.2),rgba(242,153,74,0.07))] text-[#F2994A] shadow-[0_18px_36px_rgba(242,153,74,0.12)] md:relative md:mx-0 lg:mx-auto">
                    <div className="absolute inset-[5px] rounded-[11px] border border-[#F2994A]/18" />
                    <LineIcon name={step.icon} className="relative h-7 w-7" />
                  </div>
                  <div className="space-y-1 sm:space-y-3 md:mt-6 md:text-left lg:text-center">
                    <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#626262]">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <p className={`${headingClass} text-[1.45rem] leading-[1.12] text-[#1B1D1F]`}>
                      {step.title}
                    </p>
                    <p className={`${bodyClass} max-w-xs text-base leading-7 text-[#626262] md:mx-0 lg:mx-auto`}>
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <StandardQuizCta
          id="cta"
          copy={quizCopy}
          primaryAction={projectAction("factory_estimate")}
          sourceCta="factory_quiz"
          className="mt-10 sm:mt-16 lg:mt-24 max-sm:[&>div]:p-5 max-sm:[&_h2]:text-2xl [&>div]:!bg-[#202326] [&>div_[aria-hidden='true']]:hidden"
        />

        <section className="mt-10 sm:mt-16 border-t border-[#F0F0F0] pt-7 sm:pt-12 lg:mt-24 lg:pt-16">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Питання та відповіді</p>
              <h2 className={`${headingClass} mt-4 text-3xl leading-tight text-[#1B1D1F] sm:text-4xl`}>
                Питання про матеріали та обробку
              </h2>
            </div>

            <div className="divide-y divide-[#F0F0F0] border-y border-[#F0F0F0]">
              {faqItems.map((item) => (
                <details key={item.question} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 sm:gap-6 sm:py-6 text-left marker:hidden">
                    <span className={`${headingClass} text-base sm:text-xl leading-snug text-[#1B1D1F]`}>
                      {brandifyTimberX(item.question)}
                    </span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F2994A]/24 text-xl leading-none text-[#F2994A] transition duration-200 group-open:rotate-45 group-hover:border-[#F2994A]/55">
                      +
                    </span>
                  </summary>
                  <div className="pb-5 sm:pr-14">
                    <p className={`${bodyClass} whitespace-pre-line text-base leading-8 text-[#626262]`}>
                      {brandifyTimberX(item.answer)}
                    </p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>
        </div>
      </main>

      <div className="bg-[#1b1d1f] text-white lg:[&_footer>div:first-child]:grid-cols-[0.7fr_1.9fr_1fr] lg:[&_footer>div:first-child]:gap-6">
        <div className="mx-auto w-full max-w-[88rem] px-4 md:px-6 lg:px-6">
          <SiteFooter />
        </div>
      </div>
      </div>
    </>
  );
}
