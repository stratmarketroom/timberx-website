import type { Metadata } from "next";
import { type crewDirectCtas, leelooSiteEntryUrl } from "@/lib/lead-system/attribution";
import { ProjectContact } from "@/components/lead-system/project-contact";
import Image from "next/image";
import Link from "next/link";

import { LineIcon } from "@/components/home-visuals";

import { BuilderProjects } from "../dlya-budivelnykh-kompaniy/builder-projects";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { StandardQuizCta } from "@/components/standard-quiz-cta";
import { StructuredData } from "@/components/structured-data";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildServiceSchema,
} from "@/lib/schema";
import { getSeoRobots, isSeoIndexable } from "@/lib/seo-pages";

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
    title: "Ферми для нової покрівлі",
    href: "/derevyani-fermy-mzp/",
    text: "За планом покрівлі та розташуванням опор розрахуємо й виготовимо ферми. Разом із комплектом передамо специфікацію та схему монтажу."
  },
  {
    title: "Ферми для відновлення покрівлі",
    href: "/derevyani-fermy-mzp/",
    text: "Надішліть обміри й фото наявних опор. Уточнимо, які дані потрібні для розрахунку нового комплекту ферм під ваш об’єкт."
  },
  {
    title: "Балки та колони з клеєного бруса",
    href: "/kleyeni-konstruktsii/",
    text: "Виготовимо клеєний брус, наріжемо деталі за розмірами, виберемо пази й просвердлимо отвори на ЧПУ за погодженими кресленнями."
  },
  {
    title: "Каркасні домокомплекти",
    href: "/karkasno-panelni-budynky/",
    text: "Підготуємо марковані панелі, кріплення та схеми монтажу. Можна замовити домокомплект «Сімейний» 77 чи 93 м² або надіслати свій проєкт."
  }
];

const solutionCards = [
  {
    title: "Зібрані ферми",
    text: "На заводі з’єднуємо дерев’яні елементи металозубчастими пластинами. На об’єкт ферми надходять у зібраному вигляді."
  },
  {
    title: "Специфікація",
    text: "Під час приймання звіряєте кількість і розміри конструкцій із погодженим переліком."
  },
  {
    title: "Маркування та схема монтажу",
    text: "За позначенням на фермі знаходите її місце на схемі. Це особливо зручно, коли в одному даху є кілька типів ферм."
  }
];

const benefits = [
  {
    title: "Паралельні роботи",
    text: "Щойно погодимо проєкт і комплектацію, зможемо виготовляти ферми, поки ваша бригада завершує стіни або працює на іншому об’єкті."
  },
  {
    title: "Прогнозований кошторис",
    text: "До замовлення ви знатимете ціну конструкцій і склад комплекту. Доставку розрахуємо окремо. У своєму кошторисі врахуйте розвантаження, підйом і монтаж."
  },
  {
    title: "Графік для кількох об’єктів",
    text: "Для кожної адреси погодимо черговість виготовлення й дати відвантаження. Так ви зможете планувати переїзд бригади з одного об’єкта на інший."
  }
];

const specs = [
  [
    "Конструкційна деревина",
    "C22 / C24 відповідно до розрахунку"
  ],
  [
    "Норми проєктування",
    "ДБН України, EN 1995 (Eurocode 5) відповідно до вимог проєкту"
  ],
  [
    "Програми для проєктування",
    "MiTek Pamir, Cadwork"
  ],
  [
    "Точність виготовлення",
    "1–2 мм залежно від технологічної операції"
  ],
  [
    "Прольоти покрівельних ферм",
    "До 30 м за результатами розрахунку"
  ],
  [
    "Покрівельні ферми, каркасні та модульні будинки",
    "Сумарно до 4 000 м² на місяць"
  ],
  [
    "Конструкції з клеєного бруса",
    "До 200 м³ на місяць"
  ]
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

const internalLinks = [
  {
    label: "Покрівельні ферми",
    href: "/derevyani-fermy-mzp/"
  },
  {
    label: "Клеєний брус і ЧПУ",
    href: "/kleyeni-konstruktsii/"
  },
  {
    label: "Каркасні домокомплекти",
    href: "/karkasno-panelni-budynky/"
  },
  {
    label: "Приклади робіт",
    href: "/cases/"
  }
];

const faqItems = [
  {
    question: "Чи можна замовити ферми для одного приватного будинку?",
    answer: "Так. Виготовимо комплект для одного даху. Для попереднього розрахунку надішліть план будинку з розмірами та вкажіть, де розташовані опори."
  },
  {
    question: "Як замовляти ферми для різних об’єктів бригади?",
    answer: "Для кожного об’єкта надішліть план, адресу й бажану дату монтажу. Окремо розрахуємо кожен комплект, а графік постачання узгодимо з вами для всіх адрес."
  },
  {
    question: "Що надіслати для розрахунку ферм?",
    answer: "План із розмірами, розташування опор, форму й ухил даху, тип покриття та населений пункт. Якщо маєте креслення або специфікацію, додайте їх до запиту."
  },
  {
    question: "Чи можна звернутися без готового проєкту?",
    answer: "Так. Почніть з ескізу з розмірами. Для реконструкції додайте фото та обміри. Інженер уточнить, яких даних бракує. Модель ферм і попередній розрахунок вартості підготуємо протягом 24 годин після отримання необхідних даних."
  },
  {
    question: "Чи входить кріплення до комплекту?",
    answer: "До каркасних домокомплектів додаємо кріплення. Для покрівлі перелік кріплень і комплектуючих погоджуємо окремо у специфікації до замовлення."
  },
  {
    question: "Як заздалегідь спланувати підйом ферм?",
    answer: "Повідомте про обмеження під’їзду та місце розвантаження. Уточніть габарити й масу ферм для вашого проєкту до замовлення техніки."
  },
  {
    question: "Хто виконує монтаж і чи можливий шефмонтаж?",
    answer: "Конструкції монтує замовник або його підрядник. За потреби спеціаліст TimberX проконсультує вашу бригаду на об’єкті. Обсяг і умови шефмонтажу погоджуємо заздалегідь."
  },
  {
    question: "Чи можна замовити тільки обробку деталей?",
    answer: "Так. Надішліть креслення з розмірами, кількістю деталей і потрібними операціями. Вкажіть, чий матеріал плануєте використовувати."
  },
  {
    question: "Як розраховується доставка?",
    answer: "Окремо від вартості конструкцій. Розрахунок залежить від адреси, габаритів, обсягу партії та потрібного транспорту. Працюємо в Україні та ЄС."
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
    value: "до 4 000 м²",
    label: "Ферм, каркасних і модульних будинків на місяць"
  },
  {
    icon: "globe",
    value: "Україна та ЄС",
    label: "Географія роботи"
  }
] as const;

const guarantees = [
  "Фіксація вартості та строків у договорі.",
  "Відповідність конструкцій погодженій проєктній документації.",
  "Контроль якості матеріалів і геометрії елементів.",
  "Перевірка комплектності перед відвантаженням.",
  "Специфікація для перевірки комплекту під час приймання.",
  "Гарантійний супровід після постачання."
];

const copy = {
  breadcrumbLabel: "Для бригад",
  heroEyebrow: "ДЛЯ БУДІВЕЛЬНИХ І ПОКРІВЕЛЬНИХ БРИГАД",
  heroTitle: "Готові ферми для монтажу",
  metadataTitle: "Покрівельні ферми та комплекти для бригад | TimberX",
  metadataDescription: "Готові дерев’яні ферми з маркуванням і схемами монтажу, клеєний брус з ЧПУ-обробкою та каркасні домокомплекти для будівельних і покрівельних бригад.",
  canonical: "/rishennia/dlya-bryhad/"
};

const quizCopy = {
  title: "Отримайте розрахунок ферм для вашого об’єкта",
  description: "Надішліть план покрівлі або ескіз із розмірами й розташуванням опор. Вкажіть населений пункт і бажану дату монтажу.",
  pointsTitle: "Що ви отримаєте",
  points: [
    "Модель покрівельних ферм.",
    "Попередню вартість виготовлення.",
    "Склад комплекту.",
    "Орієнтовні строки виробництва."
  ],
  button: "Заповнити коротку анкету"
};

const contactLabel = "Надіслати проєкт";
const contactStyle = "inline-flex items-center justify-center rounded-[10px] bg-[#F2994A] px-6 py-4 text-base font-semibold text-[#1B1D1F] shadow-[0_18px_36px_rgba(242,153,74,0.28)] transition hover:-translate-y-0.5 hover:bg-[#de8232]";
const heroImage = "/images/fermy-mzp/object-crane-installation-1.jpg";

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

export default function CrewsPage() {
  const previewWithoutCrm = process.env.NODE_ENV === "development" &&
    (process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" ||
      process.env.TIMBERX_QUIZ_CONFIRM !== "1");

  const projectAction = (sourceCta: typeof crewDirectCtas[number]) => previewWithoutCrm ? (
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
              serviceType: "Виготовлення покрівельних ферм та комплектів для монтажу",
              audience: ["Будівельні бригади", "Покрівельні бригади"],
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
              alt="Підйом покрівельної ферми краном на об’єкті"
              fill
              priority
              className="object-cover object-[56%_center]"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-[#1B1D1F]/54" />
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
            <h1 className={`${headingClass} max-w-[24ch] text-balance text-[clamp(1.75rem,9vw,3rem)] leading-[1.07] text-white md:text-[3.4rem] lg:text-[3.85rem] xl:text-[4.2rem]`}>
              {copy.heroTitle}
            </h1>
            <p className={`${bodyClass} mt-4 max-w-[40rem] text-base leading-6 text-white/90 md:text-lg`}>
              Отримайте готові ферми з маркуванням і схемою монтажу. Скоротіть обсяг ручної роботи на об’єкті.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 border-l-[3px] border-[#F2994A] pl-4">
              <strong className={`${headingClass} text-3xl leading-tight text-[#F2994A] sm:text-4xl`}>24 години</strong>
              <p className="text-base font-semibold leading-snug text-white">
                Модель ферм і попередній розрахунок вартості
                <span className="mt-1 block text-sm font-normal text-white/80">Після отримання вихідних даних</span>
              </p>
            </div>
            <div className="mt-6 flex flex-col text-center gap-4 sm:flex-row sm:flex-wrap">
              {projectAction("crew_hero")}
              <Link
                href="#projects"
                className="inline-flex items-center justify-center rounded-[10px] border border-white/20 bg-[rgba(255,255,255,0.04)] px-6 py-4 text-base font-semibold text-white transition hover:border-white/40 hover:bg-white/8"
              >
                Реалізовані проєкти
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
                  Що виготовимо для вашої бригади
                </h2>
              </div>
              <p className={`${bodyClass} max-w-3xl text-base leading-6 sm:text-lg sm:leading-8 text-[#4f4f4f] lg:justify-self-end lg:text-xl lg:leading-9`}>
                TimberX виготовляє та маркує конструкції на заводі. Монтаж на об’єкті виконує ваша бригада.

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
                Що входить у комплект ферм

              </h2>
            </div>
            <p className={`${bodyClass} max-w-2xl text-base leading-6 sm:leading-8 text-[#d0d0d0] lg:justify-self-end`}>
              До початку виробництва погодимо з вами розміри, розташування опор і перелік кріплень для вашого даху.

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

            <div className="grid gap-4">
              <article className="group relative sm:min-h-[13.5rem] overflow-hidden rounded-[1.3rem] border border-white/12 bg-[#202326] transition duration-200 hover:-translate-y-1 hover:border-[#F2994A]/38 hover:shadow-[0_34px_84px_rgba(0,0,0,0.32)]">
                <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0.0),rgba(242,153,74,0.55),rgba(242,153,74,0.0))]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(242,153,74,0.14),transparent_34%)] opacity-60 transition duration-200 group-hover:opacity-100" />
                <div className="absolute inset-0">
                  <Image
                    src="/images/fermy-mzp/object-roof-joint-detail-1.jpg"
                    alt="Вузол дерев’яної конструкції покрівлі"
                    fill
                    className="object-cover object-[52%_50%] transition duration-300 group-hover:scale-[1.03]"
                    sizes="(min-width: 1024px) 340px, 100vw"
                  />
                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,18,20,0.18),rgba(17,18,20,0.72))]" />
                  <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(17,18,20,0.68)_0%,rgba(17,18,20,0.5)_45%,rgba(17,18,20,0.36)_100%)]" />
                </div>
                <div className="relative flex h-full flex-col justify-end px-4 pb-4 pt-8 sm:px-5 sm:pb-5 sm:pt-14 z-10">
                  <p className={`${headingClass} text-lg leading-tight text-white transition group-hover:text-[#F2994A]`}>Менше робіт на об’єкті</p>
                  <p className={`${bodyClass} mt-2 text-base leading-6 text-white`}>
                    Бригаді не доведеться розмічати й нарізати дошки та збирати кожну ферму на майданчику.
                  </p>
                </div>
              </article>
              <article className="group relative sm:min-h-[13.5rem] overflow-hidden rounded-[1.3rem] border border-white/12 bg-[#202326] transition duration-200 hover:-translate-y-1 hover:border-[#F2994A]/38 hover:shadow-[0_34px_84px_rgba(0,0,0,0.32)]">
                <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0.0),rgba(242,153,74,0.55),rgba(242,153,74,0.0))]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(242,153,74,0.14),transparent_34%)] opacity-60 transition duration-200 group-hover:opacity-100" />
                <div className="absolute inset-0">
                  <Image
                    src="/images/fermy-mzp/object-frame-house-1.jpg"
                    alt="Монтаж дерев’яних ферм на каркасному будинку"
                    fill
                    className="object-cover object-[52%_50%] transition duration-300 group-hover:scale-[1.03]"
                    sizes="(min-width: 1024px) 340px, 100vw"
                  />
                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,18,20,0.16),rgba(17,18,20,0.72))]" />
                  <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(17,18,20,0.68)_0%,rgba(17,18,20,0.5)_45%,rgba(17,18,20,0.36)_100%)]" />
                </div>
                <div className="relative flex h-full flex-col justify-end px-4 pb-4 pt-8 sm:px-5 sm:pb-5 sm:pt-14 z-10">
                  <p className={`${headingClass} text-lg leading-tight text-white transition group-hover:text-[#F2994A]`}>Технічна підтримка бригади</p>
                  <p className={`${bodyClass} mt-2 text-base leading-6 text-white`}>
                    Інженер пояснить схему монтажу та відповість на запитання бригади. За домовленістю можливий шефмонтаж на об’єкті.
                  </p>
                </div>
              </article>
            </div>
          </div>

          <div className="relative mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-4 sm:mt-8 sm:gap-3 xl:grid-cols-4 xl:has-[:nth-child(5)]:grid-cols-5">
            {internalLinks.filter((item) => isSeoIndexable(item.href)).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${bodyClass} group inline-flex items-center justify-between gap-1 rounded-[12px] max-xl:[&:nth-child(3):nth-last-child(3)]:col-span-2 border border-[#f2994a]/26 bg-[linear-gradient(180deg,rgba(242,153,74,0.14),rgba(255,255,255,0.045))] px-2 py-2 min-h-11 sm:px-5 sm:py-4 text-sm font-semibold text-white shadow-[0_14px_32px_rgba(242,153,74,0.08)] transition duration-200 hover:-translate-y-1 hover:border-[#f2994a]/62 hover:bg-[#f2994a] hover:text-[#1b1d1f] hover:shadow-[0_22px_44px_rgba(242,153,74,0.18)] xl:flex-1`}
              >
                <span>{brandifyTimberX(item.label)}</span>
                <span className="text-[#f2994a] transition group-hover:text-[#1b1d1f]">→</span>
              </Link>
            ))}
          </div>
          <div className="mt-5 flex justify-center sm:mt-8">
            {projectAction("crew_kit")}
          </div>
          </div>
        </section>

        <section id="economics" className="relative mt-6 sm:mt-16 border-y border-[#F0F0F0] px-1 py-5 sm:py-14 sm:px-4 lg:mt-24 lg:px-6 lg:py-20">
          <div className="border-b border-[#F0F0F0] pb-6 sm:pb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Строки й кошторис</p>
            <h2 className={`${headingClass} mt-3 w-full text-balance text-[clamp(1.375rem,6.6vw,1.875rem)] leading-tight text-[#1B1D1F] sm:text-4xl lg:text-[3.2rem]`}>
              Як планувати строки та витрати на об’єкті
            </h2>
            <div className="mt-4 grid gap-4 sm:mt-8 sm:gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(28rem,0.72fr)] lg:items-stretch lg:gap-16">
              <div className="self-center">
                <dl className="grid gap-3 sm:grid-cols-2 sm:gap-6">
                  {[
                    ["7–14 робочих днів", "Покрівельні ферми та клеєний брус"],
                    ["30–60 днів", "Каркасні домокомплекти"],
                  ].map(([duration, product]) => (
                    <div key={product} className="flex flex-col border-l-[3px] border-[#F2994A] pl-4">
                      <dt className="mt-1 text-base leading-6 text-[#4f4f4f]">{product}</dt>
                      <dd className={`${headingClass} order-first text-2xl leading-tight xl:text-[1.7rem]`}>{duration}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 leading-6 text-[#595959]">
                  Строки виробництва рахуємо від погодження проєкту та комплектації.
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
                    <p className="text-[10px] font-normal uppercase tracking-[0.28em] text-[#F2994A]">Виготовлення на заводі</p>
                    <p className={`${headingClass} mt-2 text-[2rem] leading-none text-white sm:text-[2.8rem]`}>
                      Готові ферми
                    </p>
                    <p className={`${bodyClass} mt-2 max-w-[20rem] text-sm leading-5 text-white/80`}>
                      Нарізаємо деталі та збираємо ферми за вашим проєктом.
                    </p>
                    <p className="mt-3 border-t border-white/15 pt-3 text-lg font-bold text-white">Перед відвантаженням</p>
                    <p className="mt-1 max-w-[20rem] text-sm leading-5 text-white/80">Перевіряємо геометрію ферм, маркування й комплектність партії.</p>
                    <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#F2994A] transition duration-300 group-hover:text-white">
                      Переглянути виробництво
                      <span className="transition duration-300 group-hover:translate-x-1">→</span>
                    </p>
                  </div>
                </div>
              </Link>
            </div>
          </div>
          <div className="grid gap-2 pt-1 sm:gap-12 sm:pt-12 lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:gap-20 xl:gap-24">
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

            <aside className="border-t border-[#F0F0F0] pt-5 sm:pt-10 lg:border-l lg:border-t-0 lg:pl-14 lg:pt-8 xl:pl-16">
              <h3 className={`${headingClass} text-lg font-bold leading-tight text-[#1B1D1F] sm:text-[1.8rem]`}>
                Технічні можливості виробництва
              </h3>
              <div className="mt-3 sm:mt-5 divide-y divide-[#F0F0F0] border-y border-[#F0F0F0]">
                {specs.map(([key, value]) => (
                  <div key={key} className="py-2 sm:py-3">
                    <p className="text-sm font-semibold text-[#934f15]">{key}</p>
                    <p className={`${bodyClass} text-base leading-6 sm:mt-1 text-[#686868]`}>{value}</p>
                  </div>
                ))}
              </div>
            </aside>
          </div>
          <div className="mt-6 flex justify-center sm:mt-10">
            {projectAction("crew_economics")}
          </div>
        </section>

        <section id="projects" className="scroll-mt-24 rounded-[2rem] bg-[#1B1D1F] p-4 py-7 sm:p-9 lg:p-12">
          <h2 className={`${headingClass} text-2xl leading-tight text-white sm:text-4xl lg:text-[3.2rem]`}>
            Реалізовані проєкти <TimberXWord />
          </h2>
          <BuilderProjects trussesOnly />
          <div className="mt-6 border-t border-white/15 pt-5 text-center">
            <Link href="/cases/" className="inline-block py-2 font-semibold text-[#F2994A] hover:underline">
              Усі реалізовані проєкти →
            </Link>
          </div>
        </section>

        <section className="mt-10 sm:mt-16 lg:mt-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">ГАРАНТІЇ</p>
            <h2 className={`${headingClass} mt-4 text-3xl leading-tight text-[#1B1D1F] sm:text-4xl`}>
              За що відповідає TimberX
            </h2>
            <p className="mt-5 max-w-4xl text-base leading-6 sm:text-lg sm:leading-8 text-[#4f4f4f]">TimberX відповідає за погоджений обсяг проєктування, якість виготовлення та комплектність поставки.</p>
          </div>
          <div className="mt-5 grid gap-4 sm:mt-10 sm:gap-8 lg:grid-cols-[1.18fr_0.82fr] lg:items-center">
            <div className="flex flex-col justify-center py-2">
              <ul className={`${bodyClass} space-y-3 text-base leading-6 sm:space-y-5 sm:text-lg sm:leading-8 text-[#4f4f4f]`}>
                {guarantees.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-[#F2994A]" />
                    <span>{item}</span>
                  </li>
                ))}

              </ul>
            </div>

            <div className="flex justify-start lg:justify-end">
              <article className="group relative flex w-full max-w-[32rem] flex-col justify-center overflow-hidden rounded-[14px] border border-[#F2994A]/36 bg-[#202124] p-5 sm:p-8 shadow-[0_18px_42px_rgba(27,29,31,0.22),0_0_28px_rgba(242,153,74,0.08)] transition duration-300 hover:-translate-y-1.5 hover:border-[#F2994A]/74 hover:shadow-[0_30px_64px_rgba(27,29,31,0.32),0_0_42px_rgba(242,153,74,0.18)]">
                <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(242,153,74,0.16),rgba(255,255,255,0.035)_48%,rgba(242,153,74,0.1))]" />
                <div className="absolute -right-14 -top-20 h-48 w-48 rounded-full bg-[#F2994A]/18 blur-3xl transition duration-300 group-hover:bg-[#F2994A]/26" />
                <div className="absolute inset-x-4 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.46),rgba(242,153,74,0))]" />
                <div className="relative flex items-center gap-4 sm:flex-col sm:items-start sm:gap-6">
                  <LineIcon name="shield" className="h-12 w-12 shrink-0 text-[#F2994A] sm:h-16 sm:w-16" />
                  <h3 className={`${headingClass} text-lg leading-tight text-white sm:text-2xl`}>
                    <span className="mb-1 block text-3xl text-[#F2994A] sm:text-5xl">10 років</span>
                    гарантії на конструктивну цілісність покрівельних ферм
                  </h3>
                </div>
              </article>
            </div>
          </div>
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
          primaryAction={projectAction("crew_estimate")}
          sourceCta="crew_quiz"
          preview={
            <a href="/images/fermy-mzp/case-commercial-shipment.png" target="_blank" rel="noopener noreferrer"
              className="group mx-auto block w-full max-w-[30rem] rounded-2xl text-sm font-semibold text-[#ffab61] hover:underline lg:justify-self-end">
              <span className="relative mb-3 hidden aspect-square overflow-hidden rounded-2xl bg-white sm:block">
                <Image src="/images/fermy-mzp/case-commercial-shipment.png" alt="Креслення ферми загальною довжиною 22 м"
                  fill className="object-contain p-3" sizes="480px" />
              </span>
              Приклад креслення ферми ↗
            </a>
          }
          className="mt-10 sm:mt-16 lg:mt-24 max-sm:[&>div]:p-5 max-sm:[&_h2]:text-2xl [&>div]:!bg-[#202326] [&>div_[aria-hidden='true']]:hidden"
        />

        <section className="mt-10 sm:mt-16 border-t border-[#F0F0F0] pt-7 sm:pt-12 lg:mt-24 lg:pt-16">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Питання та відповіді</p>
              <h2 className={`${headingClass} mt-4 text-3xl leading-tight text-[#1B1D1F] sm:text-4xl`}>
                Що уточнити до замовлення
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
