import { ProjectContact } from "@/components/lead-system/project-contact";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { LineIcon } from "@/components/home-visuals";
import type { IconName } from "@/components/home-visuals";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { StandardQuizCta } from "@/components/standard-quiz-cta";
import { pageMetadata } from "@/lib/page-metadata";

const headingClass = "font-['Montserrat',_Arial,_sans-serif] font-bold";
const bodyClass = "font-['Inter',_Arial,_sans-serif]";

export const metadata: Metadata = pageMetadata({
  title: "Клеєний брус, балки та гнутоклеєні конструкції від виробника | TimberX",
  description:
    "Виробництво клеєного бруса від 39 000 грн/м³. Балки, колони, гнутоклеєні конструкції, домокомплекти, ЧПУ-обробка та виробничий субпідряд TimberX.",
  path: "/kleyeni-konstruktsii/",
  image: "/images/glulam/glulam-hero-architecture.jpg",
});

const heroMetrics: Array<{ icon: IconName; value: string; label: string }> = [
  { icon: "factory", value: "до 200 м³ / місяць", label: "виробнича потужність" },
  { icon: "calculator", value: "від 39 000 грн / м³", label: "орієнтовна вартість" },
  { icon: "delivery", value: "7–14 робочих днів", label: "типовий строк виготовлення" },
  { icon: "shield", value: "Гарантія 5 років", label: "на клеєний брус" },
];

const products: Array<{ icon: IconName; title: string; description: string; items: string[]; note: string }> = [
  {
    icon: "beam",
    title: "Клеєний конструктивний брус",
    description: "Несучі елементи із заданими розмірами, розрахунковими характеристиками та стабільною геометрією.",
    items: ["балки, колони та опорні конструкції", "перекриття й елементи покрівель", "несучі каркаси та фахверкові елементи"],
    note: "Індивідуальні перерізи відповідно до проєкту.",
  },
  {
    icon: "projects",
    title: "Стіновий брус і домокомплекти",
    description: "Заводське виготовлення комплектів для будівельних компаній, виробників будинків і генпідрядників.",
    items: ["стіновий брус 240 × 230 мм", "довжина елементів до 13 000 мм", "ЧПУ-підготовка вузлів і з’єднань"],
    note: "Точна комплектація та можливість серійного виготовлення.",
  },
  {
    icon: "settings",
    title: "Гнутоклеєні конструкції",
    description: "Радіусні й криволінійні конструкції складної геометрії для великих прольотів.",
    items: ["гнутоклеєні несучі балки", "дерев’яні арки та радіусні елементи", "криволінійні покрівельні конструкції"],
    note: "Геометрія та радіус визначаються відповідно до проєкту.",
  },
  {
    icon: "blueprint",
    title: "GLT-панелі та інші вироби",
    description: "Додаткові конструктивні елементи для потреб будівельних і виробничих підприємств.",
    items: ["GLT-панелі", "рейка та брусок", "елементи за специфікаціями замовника"],
    note: "Розміри, характеристики та обсяги погоджуються індивідуально.",
  },
];

const productionCapabilities: Array<{ icon: IconName; title: string; description: string }> = [
  { icon: "factory", title: "Власні преси", description: "Стабільна якість склеювання та контроль геометрії." },
  { icon: "settings", title: "ЧПУ-обробка", description: "Точна підготовка вузлів і з’єднань за документацією." },
  { icon: "shield", title: "Контроль геометрії", description: "Перевірка розмірів і якості на кожному етапі." },
  { icon: "blueprint", title: "Інженерне проєктування", description: "Розрахунки, креслення та специфікації для подальшого виробництва." },
  { icon: "delivery", title: "Комплектування і шефмонтаж", description: "Підготовка комплекту та технічний супровід монтажної команди замовника." },
];

const applications = [
  { title: "Промислові об’єкти", description: "Каркаси, балки й покрівельні системи для виробничих, складських і логістичних будівель.", image: "/images/glulam/large-span-construction.jpg", position: "object-[52%_50%]" },
  { title: "Громадські та спортивні споруди", description: "Великопролітні балки та арки для залів, манежів, торговельних і багатофункціональних просторів.", image: "/images/glulam/pool-curved-beams.jpg", position: "object-[55%_48%]" },
  { title: "Будинки та комплекси", description: "Стіновий брус, перекриття й домокомплекти для житлових, готельних і туристичних об’єктів.", image: "/images/glulam/timber-house.jpg", position: "object-[52%_50%]" },
  { title: "Фахверк та індивідуальні рішення", description: "Несучі каркаси й конструкції складної геометрії для сучасної архітектури.", image: "/images/glulam/sports-hall-curved-beams.jpg", position: "object-[50%_50%]" },
] as const;

const processSteps: Array<{ number: string; icon: IconName; title: string; description: string }> = [
  { number: "01", icon: "request", title: "Отримуємо ТЗ", description: "Проєкт, креслення або специфікація." },
  { number: "02", icon: "calculator", title: "Попередній прорахунок", description: "Вартість, строки й формат роботи." },
  { number: "03", icon: "blueprint", title: "Узгоджуємо рішення", description: "Параметри, комплектація та документація." },
  { number: "04", icon: "factory", title: "Виготовляємо", description: "Виробництво й ЧПУ-обробка." },
  { number: "05", icon: "delivery", title: "Контроль і відвантаження", description: "Перевірка, комплектування та передача." },
];

const technicalMetrics: Array<{ icon: IconName; value: string; label: string }> = [
  { icon: "beam", value: "240 × 230 мм", label: "стіновий клеєний брус" },
  { icon: "blueprint", value: "до 13 000 мм", label: "довжина стінового бруса" },
  { icon: "projects", value: "до 200 × 700 мм", label: "гнутоклеєні конструкції" },
  { icon: "settings", value: "ЧПУ", label: "механізована обробка" },
];

const technicalAdvantages = [
  "стабільність геометричних розмірів",
  "великі прольоти з меншою кількістю проміжних опор",
  "заводська точність вузлів і з’єднань",
  "прямі, радіусні та криволінійні елементи",
  "скорочення ручної обробки на будівельному майданчику",
] as const;

const faqItems = [
  {
    question: "Скільки коштує клеєний конструктивний брус?",
    answer: "Орієнтовна вартість — від 39 000 грн/м³. Остаточна ціна залежить від типу продукції, перерізів, обсягу замовлення, складності геометрії, проєктування, ЧПУ-обробки та комплектації.",
  },
  {
    question: "Які види продукції ви виготовляєте?",
    answer: "Стіновий і конструктивний клеєний брус, балки, колони, GLT-панелі, гнутоклеєні конструкції, фахверкові та інші домокомплекти, рейку, брусок і елементи за специфікаціями замовника.",
  },
  {
    question: "Чи можна замовити гнутоклеєні балки нестандартної форми?",
    answer: "Так. Виготовляємо радіусні та криволінійні конструкції складної геометрії. Технічну можливість, переріз і радіус визначаємо після аналізу проєкту.",
  },
  {
    question: "Чи працюєте ви на умовах виробничого субпідряду?",
    answer: "Так. Виконуємо окремі технологічні операції або комплексне виготовлення за готовим проєктом чи технічним завданням, включно із серійними замовленнями та довгостроковою кооперацією.",
  },
  {
    question: "Чи виконуєте ви ЧПУ-обробку клеєного бруса?",
    answer: "Так. Виконуємо механізовану обробку елементів і точну підготовку конструктивних вузлів та з’єднань відповідно до проєктної документації.",
  },
  {
    question: "Які строки виробництва?",
    answer: "Типовий строк виготовлення клеєного бруса та конструкцій становить 7–14 робочих днів після отримання й погодження необхідних даних. Остаточний строк залежить від обсягу та складності замовлення.",
  },
] as const;

const projectExamples = [
  { title: "Громадська споруда з гнутоклеєних конструкцій", image: "/images/glulam/glulam-hero-architecture.jpg", position: "object-[56%_54%]" },
  { title: "Великопролітні арки для виробничого об’єкта", image: "/images/glulam/curved-beam-installation.jpg", position: "object-[50%_48%]" },
] as const;

// Увімкнути після додавання підтверджених проєктів клеєного брусу TimberX.
const SHOW_GLULAM_PROJECTS = false;

function OrangeLineIcon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <span className={`flex h-14 w-14 items-center justify-center rounded-[16px] border border-[#F2994A]/35 bg-[#F2994A]/8 text-[#F2994A] ${className}`}>
      <LineIcon name={name} className="h-8 w-8" />
    </span>
  );
}

function BrandName() {
  return (
    <span className="whitespace-nowrap">
      <span>Timber</span>
      <span className="font-extrabold text-[#F2994A]">X</span>
    </span>
  );
}

export default function GlulamStructuresPage() {
  return (
    <div className={`${bodyClass} min-h-screen overflow-hidden bg-[#1B1D1F] text-white`}>
      <main>
        <section className="relative min-h-[100svh] overflow-hidden">
          <div className="absolute inset-0">
            <Image
              src="/images/glulam/glulam-hero-architecture.jpg"
              alt="Великопролітна конструкція з клеєного бруса"
              fill
              priority
              className="object-cover object-[57%_center]"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-[#101214]/48" />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(13,15,17,0.96)_0%,rgba(13,15,17,0.84)_33%,rgba(13,15,17,0.28)_72%,rgba(13,15,17,0.18)_100%)]" />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(12,13,15,0.14),rgba(12,13,15,0.08)_45%,rgba(12,13,15,0.92)_100%)]" />
          </div>

          <div className="relative z-20"><SiteHeader /></div>

          <div className="relative z-10 flex min-h-[calc(100svh-8rem)] items-end px-4 pb-10 pt-16 md:px-6 md:pb-14 lg:px-6 lg:pb-16">
            <div className="mx-auto w-full max-w-[88rem]">
              <div className="max-w-[72rem]">
                <p className="inline-flex rounded-full border border-white/14 bg-black/24 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.23em] text-white/78 backdrop-blur-md sm:text-[11px] sm:tracking-[0.28em]">
                  Клеєний брус та інженерні конструкції власного виробництва
                </p>
                <h1 className={`${headingClass} mt-5 text-[2.55rem] leading-[1.02] sm:text-5xl md:text-[3.75rem] lg:text-[4.25rem] xl:text-[4.4rem]`}>
                  <span className="lg:block">Клеєний брус та інженерні</span>{" "}
                  <span className="lg:block">дерев’яні конструкції</span>
                </h1>
                <p className="mt-6 max-w-[51rem] text-base leading-7 text-white/76 md:text-lg md:leading-8">
                  Проєктуємо та виготовляємо клеєний брус і дерев’яні конструкції — від окремих елементів до готових комплектів за індивідуальними та серійними проєктами.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <ProjectContact sourceCta="glulam_hero" className="inline-flex min-h-14 items-center justify-center rounded-[10px] bg-[#F2994A] px-7 py-4 font-semibold text-[#17191B] shadow-[0_18px_42px_rgba(242,153,74,0.3)] transition hover:-translate-y-0.5 hover:bg-[#e88d3d]">
                    Надіслати проєкт на прорахунок
                  </ProjectContact>
                  <Link href="#production" className="inline-flex min-h-14 items-center justify-center rounded-[10px] border border-white/18 bg-white/5 px-7 py-4 font-semibold transition hover:border-white/35 hover:bg-white/10">
                    Переглянути можливості
                  </Link>
                </div>
              </div>

              <div className="mt-12 grid gap-5 border-t border-white/12 pt-7 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
                {heroMetrics.map((metric, index) => (
                  <div key={metric.value} className={`flex gap-4 lg:px-7 ${index === 0 ? "lg:pl-0" : "lg:border-l lg:border-white/12"}`}>
                    <OrangeLineIcon name={metric.icon} className="h-12 w-12 shrink-0 rounded-[14px]" />
                    <div>
                      <p className="font-semibold text-[#F2994A] md:text-lg">{metric.value}</p>
                      <p className="mt-1 text-sm leading-5 text-white/58">{metric.label}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-6 flex items-center justify-end gap-2 text-sm text-white/62">
                <LineIcon name="delivery" className="h-5 w-5 text-[#F2994A]" /> Доставка розраховується окремо
              </p>
            </div>
          </div>
        </section>

        <div className="px-4 py-10 md:px-6 lg:px-6 lg:py-12">
          <div className="mx-auto flex max-w-[88rem] flex-col gap-10 lg:gap-12">
            <section id="products" className="rounded-[30px] border border-[#d6cec3] bg-[#EEE9E1] p-7 text-[#1B1D1F] shadow-[0_28px_74px_rgba(0,0,0,0.18)] sm:p-9 lg:p-10">
              <h2 className={`${headingClass} text-3xl sm:text-4xl`}>Що ми виготовляємо</h2>
              <p className="mt-4 max-w-[52rem] text-base leading-7 text-[#4c4945]">
                Виготовляємо окремі конструктивні елементи та готові комплекти для житлового, комерційного й промислового будівництва. Працюємо з індивідуальними та серійними проєктами відповідно до технічних завдань замовників.
              </p>
              <div className="mt-8 grid gap-5 md:grid-cols-2 lg:gap-6">
                {products.map((product) => (
                  <article
                    key={product.title}
                    className="flex h-full flex-col rounded-[22px] bg-[#FAF7F1] p-6 shadow-[0_20px_44px_rgba(54,43,31,0.12),0_3px_10px_rgba(54,43,31,0.08)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_26px_54px_rgba(54,43,31,0.17),0_5px_14px_rgba(54,43,31,0.1)] sm:p-7"
                  >
                    <OrangeLineIcon
                      name={product.icon}
                      className="!border-transparent !bg-transparent !text-[#E37E27] !shadow-none [&_svg]:scale-110"
                    />
                    <h3 className={`${headingClass} mt-6 text-2xl text-[#202326]`}>{product.title}</h3>
                    <p className="mt-3 text-[1.03rem] leading-7 text-[#34373A]">{product.description}</p>
                    <ul className="mt-5 space-y-2.5 text-[0.95rem] leading-6 text-[#4D5154]">
                      {product.items.map((item) => (
                        <li key={item} className="flex gap-3">
                          <span className="mt-[0.62rem] h-1.5 w-1.5 shrink-0 rounded-full bg-[#E37E27]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-auto pt-6 text-sm font-medium leading-6 text-[#9A561C]">{product.note}</p>
                  </article>
                ))}
              </div>

              <div className="mt-9 flex flex-col gap-5 border-t border-[#CFC5B8] pt-7 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-[44rem] text-base leading-7 text-[#4C4945]">
                  Надішліть креслення, специфікацію або технічне завдання. Підготуємо попередній прорахунок вартості та строків виготовлення.
                </p>
                <Link
                  href="#cta"
                  className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[#F2994A] px-6 py-3.5 font-semibold text-[#17191B] shadow-[0_16px_34px_rgba(201,112,35,0.22)] transition hover:-translate-y-0.5 hover:bg-[#E88D3D]"
                >
                  Отримати прорахунок
                </Link>
              </div>
            </section>

            <section id="specs" className="rounded-[30px] border border-white/10 bg-[#24272A] p-7 shadow-[0_30px_80px_rgba(0,0,0,0.22)] sm:p-9 lg:p-10">
              <h2 className={`${headingClass} text-3xl leading-tight sm:text-4xl`}>Технічні характеристики</h2>

              <div className="mt-8 grid gap-5 border-t border-white/12 pt-7 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
                {technicalMetrics.map((metric, index) => (
                  <div key={metric.label} className={`flex gap-4 lg:px-7 ${index === 0 ? "lg:pl-0" : "lg:border-l lg:border-white/12"}`}>
                    <OrangeLineIcon name={metric.icon} className="h-12 w-12 shrink-0 rounded-[14px]" />
                    <div>
                      <p className="font-semibold text-[#F2994A] md:text-lg">{metric.value}</p>
                      <p className="mt-1 text-sm leading-5 text-white/58">{metric.label}</p>
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-7 max-w-[64rem] border-t border-white/12 pt-6 leading-7 text-white/68">
                Конкретні розміри, характеристики та конфігурація визначаються відповідно до проєкту, специфікації й виробничих можливостей.
              </p>
            </section>

            <section id="production" className="px-1 sm:px-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#F2994A]">Виробнича кооперація</p>
                <h2 className={`${headingClass} mt-3 text-3xl leading-tight sm:text-4xl lg:text-5xl`}>Виробничий субпідряд і CNC-обробка</h2>
                <p className="mt-5 max-w-[72rem] text-base leading-7 text-white/68 sm:text-lg sm:leading-8">
                  <BrandName /> — технологічний партнер виробничих і будівельних підприємств. Виготовляємо клеєний брус і дерев’яні конструкції за вашими кресленнями — від окремої технологічної операції до готового комплекту.
                </p>
              </div>

              <div className="mt-10 grid gap-8 lg:grid-cols-[1.04fr_0.96fr] lg:items-center lg:gap-12">
                <div className="relative min-h-[22rem] sm:min-h-[28rem] lg:min-h-[36rem]">
                  <Image src="/images/glulam/glulam-section.png" alt="Переріз клеєного бруса" fill className="object-contain p-4 sm:p-8" sizes="(min-width: 1024px) 52vw, 100vw" />
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(242,153,74,0.08),transparent_62%)]" />
                </div>

                <div>
                  <div className="space-y-3">
                    {productionCapabilities.map((capability) => (
                      <div key={capability.title} className="flex gap-4 rounded-[16px] border border-white/12 bg-black/10 p-4 transition hover:border-[#F2994A]/38 hover:bg-white/5">
                        <LineIcon name={capability.icon} className="mt-0.5 h-7 w-7 shrink-0 text-[#F2994A]" />
                        <div><h3 className="font-semibold">{capability.title}</h3><p className="mt-1 text-sm leading-6 text-white/58">{capability.description}</p></div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-7 border-t border-white/10 pt-6">
                    <h3 className={`${headingClass} text-xl`}>Формати співпраці</h3>
                    <ul className="mt-4 grid gap-2 text-sm leading-6 text-white/68 sm:grid-cols-2">
                      {["за готовим проєктом", "за технічним завданням", "окремі технологічні операції", "серійні замовлення", "довгострокова виробнича кооперація", "комплексне виготовлення та комплектування"].map((item) => (
                        <li key={item} className="flex gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F2994A]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href="/rishennia/dlya-zavodiv-ta-vyrobnytstv/" className="mt-3 inline-block font-semibold text-[#ffab61] hover:underline">Виробничий субпідряд для підприємств →</Link>
                  </div>
                </div>
              </div>
            </section>

            <section id="curved" className="relative min-h-[30rem] overflow-hidden rounded-[30px] border border-white/10 shadow-[0_30px_80px_rgba(0,0,0,0.24)] lg:min-h-[34rem]">
              <Image src="/images/glulam/curved-beam-installation.jpg" alt="Монтаж гнутоклеєної арки" fill className="object-cover object-[54%_50%]" sizes="(min-width: 1440px) 1408px, 100vw" />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(17,19,21,0.94)_0%,rgba(17,19,21,0.8)_40%,rgba(17,19,21,0.2)_78%,rgba(17,19,21,0.12)_100%)]" />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,20,22,0.08),rgba(18,20,22,0.48)_100%)]" />
              <div className="relative flex min-h-[30rem] max-w-[48rem] flex-col justify-center p-7 sm:p-10 lg:min-h-[34rem] lg:p-14">
                <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#F2994A]">Особлива компетенція</p>
                <h2 className={`${headingClass} mt-4 text-3xl leading-tight sm:text-4xl lg:text-5xl`}>Великопролітні гнутоклеєні конструкції</h2>
                <p className="mt-5 max-w-[40rem] text-base leading-7 text-white/74 sm:text-lg sm:leading-8">
                  Виготовлення гнутоклеєних конструкцій — одна з ключових технологічних компетенцій <BrandName />. Спеціалізоване обладнання та власні інженерні компетенції дозволяють виробляти гнуті балки, арки, радіусні елементи й конструкції складної геометрії за індивідуальним проєктом.
                </p>
                <div className="mt-7 flex flex-wrap gap-3 text-sm text-white/72">
                  {["переріз до 200 × 700 мм", "радіус за проєктом", "індивідуальні та серійні замовлення", "ЧПУ-обробка"].map((item) => (
                    <span key={item} className="rounded-full border border-white/14 bg-black/24 px-4 py-2 backdrop-blur-sm">{item}</span>
                  ))}
                </div>
                <ProjectContact sourceCta="glulam_production" className="mt-8 inline-flex w-fit items-center justify-center rounded-[10px] bg-[#F2994A] px-6 py-3.5 font-semibold text-[#17191B] shadow-[0_18px_38px_rgba(242,153,74,0.25)] transition hover:-translate-y-0.5 hover:bg-[#e88d3d]">
                  Надіслати проєкт на прорахунок
                </ProjectContact>
              </div>
            </section>

            <section id="applications" className="rounded-[30px] border border-[#d6cec3] bg-[#EEE9E1] p-7 text-[#1B1D1F] shadow-[0_28px_74px_rgba(0,0,0,0.18)] sm:p-9 lg:p-10">
              <div className="grid gap-8 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:gap-14">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#A75B19]">Де працюють конструкції</p>
                  <h2 className="sr-only">Сфери застосування</h2>
                  <p className="mt-4 max-w-[34rem] text-base leading-7 text-[#4D4944] sm:text-lg sm:leading-8">
                    Клеєний брус і великопролітні дерев’яні конструкції для промислових, громадських, житлових та архітектурно складних об’єктів.
                  </p>
                </div>

                <div className="lg:pt-[1.85rem]">
                  <h3 className={`${headingClass} text-2xl leading-tight text-[#202326] sm:text-3xl`}>Чому клеєні конструкції ефективні</h3>
                  <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
                    {technicalAdvantages.map((item, index) => (
                      <li
                        key={item}
                        className={`grid grid-cols-[1.75rem_1fr] gap-2.5 border-t border-[#CFC5B8] pt-3 text-[0.95rem] leading-6 text-[#4D5154] ${["sm:col-start-1 sm:row-start-1","sm:col-start-1 sm:row-start-2","sm:col-start-2 sm:row-start-1","sm:col-start-1 sm:row-start-3","sm:col-start-2 sm:row-start-2"][index]}`}
                      >
                        <span className="pt-0.5 text-xs font-semibold tracking-[0.16em] text-[#C56C20]">{String([1, 3, 2, 5, 4][index]).padStart(2, "0")}</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-10 grid gap-4 lg:grid-cols-12">
                {applications.map((application, index) => (
                  <article
                    key={application.title}
                    className={`relative min-h-[21rem] overflow-hidden rounded-[20px] border border-black/10 bg-[#272A2D] lg:min-h-[23rem] ${index === 0 || index === 3 ? "lg:col-span-7" : "lg:col-span-5"}`}
                  >
                    <Image
                      src={application.image}
                      alt={application.title}
                      fill
                      className={`object-cover brightness-[0.72] contrast-[1.12] saturate-[0.68] ${application.position}`}
                      sizes="(min-width: 1024px) 58vw, 100vw"
                    />
                    <div className="absolute inset-0 bg-[#17191B]/18" />
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,19,21,0.08)_16%,rgba(18,19,21,0.97)_100%)]" />
                    <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7">
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <span className="block h-0.5 w-10 bg-[#F2994A]" />
                        <span className="text-xs font-semibold tracking-[0.2em] text-[#F2994A]">{String(index + 1).padStart(2, "0")}</span>
                      </div>
                      <h3 className={`${headingClass} max-w-[34rem] text-2xl leading-tight text-white`}>{application.title}</h3>
                      <p className="mt-3 max-w-[38rem] text-sm leading-6 text-white/72 sm:text-base sm:leading-7">{application.description}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section id="process" className="space-y-10 px-1 sm:px-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Від запиту до готового комплекту</p>
                <h2 className={`${headingClass} mt-3 text-3xl leading-tight text-white sm:text-4xl`}>Як відбувається співпраця</h2>
                <p className="mt-4 max-w-4xl text-lg leading-8 text-white/76">
                  Від першого запиту до відвантаження готових конструкцій — чіткий, прогнозований і контрольований процес.
                </p>
              </div>

              <div className="relative">
                <div className="absolute bottom-0 left-6 top-0 w-px bg-[linear-gradient(180deg,rgba(242,153,74,0.08),rgba(242,153,74,0.45),rgba(242,153,74,0.08))] md:hidden" />
                <div className="absolute left-0 right-0 top-6 hidden h-px bg-[linear-gradient(90deg,rgba(242,153,74,0.08),rgba(242,153,74,0.5),rgba(242,153,74,0.08))] lg:block" />
                <div className="grid gap-8 md:grid-cols-2 md:gap-8 lg:grid-cols-5 lg:gap-6">
                  {processSteps.map((step) => (
                    <article key={step.number} className="relative pl-16 md:pl-0">
                      <div className="absolute left-0 top-0 flex h-12 w-12 items-center justify-center rounded-[16px] border border-[#F2994A]/42 bg-[linear-gradient(180deg,rgba(242,153,74,0.22),rgba(242,153,74,0.08))] text-[#F2994A] shadow-[0_18px_36px_rgba(242,153,74,0.12)] md:relative md:mx-0 lg:mx-auto">
                        <div className="absolute inset-[5px] rounded-[11px] border border-[#F2994A]/18" />
                        <LineIcon name={step.icon} className="relative h-7 w-7" />
                      </div>
                      <div className="space-y-3 md:mt-6 md:text-left lg:text-center">
                        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#A8A29A]">{step.number}</p>
                        <h3 className={`${headingClass} text-[1.45rem] leading-[1.08] text-white`}>{step.title}</h3>
                        <p className="max-w-xs text-base leading-7 text-white/72 md:mx-0 lg:mx-auto">{step.description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {SHOW_GLULAM_PROJECTS ? (
              <section id="projects" className="rounded-[30px] border border-white/10 bg-white/5 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.22)] sm:p-8 lg:p-10">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div><p className="text-xs font-semibold uppercase tracking-[0.26em] text-white/62">Проєкти <BrandName /></p><h2 className={`${headingClass} mt-3 text-3xl sm:text-4xl`}>Приклади реалізованих проєктів</h2></div>
                  <Link href="/proekty/" className="font-semibold text-[#F2994A] transition hover:text-[#ffb067]">Переглянути всі проєкти →</Link>
                </div>
                <div className="mt-8 grid gap-5 lg:grid-cols-2">
                  {projectExamples.map((project) => (
                    <article key={project.title} className="group relative min-h-[23rem] overflow-hidden rounded-[22px] border border-white/10">
                      <Image src={project.image} alt={project.title} fill className={`object-cover transition duration-500 group-hover:scale-[1.025] ${project.position}`} sizes="(min-width: 1024px) 50vw, 100vw" />
                      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,19,21,0.04)_25%,rgba(18,19,21,0.94)_100%)]" />
                      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6"><h3 className={`${headingClass} max-w-[25rem] text-2xl leading-tight`}>{project.title}</h3><span className="text-3xl text-[#F2994A]">→</span></div>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            <section id="faq" className="space-y-10 px-1 sm:px-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#F2994A]">FAQ</p>
                <h2 className={`${headingClass} mt-3 text-3xl leading-tight text-white sm:text-4xl`}>Часті запитання</h2>
                <p className="mt-4 max-w-4xl text-lg leading-8 text-white/76">
                  Вартість, строки, нестандартні конструкції, виробничий субпідряд і підготовка даних для прорахунку.
                </p>
              </div>

              <div className="divide-y divide-white/10 border-y border-white/10">
                {faqItems.map((item) => (
                  <details key={item.question} className="group py-1">
                    <summary className="cursor-pointer py-5 pr-5 text-lg font-semibold leading-7 text-white transition marker:text-[#F2994A] hover:text-[#F2994A]">
                      {item.question}
                    </summary>
                    <p className="max-w-4xl pb-5 pr-5 leading-7 text-white/68">{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>

            <StandardQuizCta id="cta" />
          </div>
        </div>
      </main>

      <div className="mx-auto w-full max-w-[88rem] px-4 md:px-6 lg:px-6"><SiteFooter /></div>
    </div>
  );
}
