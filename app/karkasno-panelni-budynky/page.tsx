import { WorkshopGallery } from "./workshop-gallery";
import Image from "next/image";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductLayout, FaqSection } from "@/components/product-page";
import { LineIcon } from "@/components/home-visuals";
import { EstimateQuizModal } from "@/components/lead-system/estimate-quiz";
import { ZoomableImage } from "@/components/zoomable-image";
import { ProjectRealizationShowcase } from "@/components/project-realization-showcase";
import { findTypicalProject } from "@/lib/typical-projects";
import { getSeoRobots } from "@/lib/seo-pages";
import { ProjectContact } from "@/components/lead-system/project-contact";
import { frameHomesLeelooSiteEntryUrl } from "@/lib/lead-system/attribution";
import {
  intro, navigation, specs, applications, assemblyRoles, benefits, quoteItems, steps,
  guarantees, homes, building, workshopSteps, production, questions,
} from "./content";

const path = "/karkasno-panelni-budynky/";
const title = "Каркасно-панельні будинки та домокомплекти | TimberX";
const description = "Каркасно-панельні будинки 77 і 93 м² від TimberX. Заводська готовність домокомплекту — 60%. Комерційна пропозиція за типовим проєктом протягом 24 годин.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: path },
  robots: getSeoRobots(path),
  openGraph: { title, description, url: path, images: [intro.hero.imageSrc] },
  twitter: { card: "summary_large_image", title, description, images: [intro.hero.imageSrc] },
};

const project77 = findTypicalProject("karkasno-panelnyi-budynok-77m")!;
const project93 = findTypicalProject("panelno-modulnyi-budynok-93m")!;
const sequence = project93.realizationSequence;
const assemblyPreview = sequence && {
  ...sequence,
  title: "Приклад складання",
  frames: sequence.frames.filter((_, index) => [3, 6, 7, 8, 17, 18].includes(index)),
};
const project77Path = "/proekty/karkasno-panelnyi-budynok-77m/";
const project93Path = "/proekty/panelno-modulnyi-budynok-93m/";
const direction = "Каркасні будинки";
const card = "rounded-[1.5rem] border border-white/10 bg-[#24272a] p-5 sm:p-7";
const link = "inline-flex items-center gap-2 font-semibold text-[#f9a65e] hover:underline";
const icons = ["developers", "calculator", "community", "projects"] as const;

function Heading({ label, children }: { label: string; children: string }) {
  return (
    <div>
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.22em] text-[#f2994a]">{label}</p>
      <h2 className="max-w-[35ch] text-balance font-['Montserrat',Arial,sans-serif] text-3xl font-bold leading-tight sm:text-4xl">{children}</h2>
    </div>
  );
}

function Photo({ src, alt }: { src: string; alt: string }) {
  return (
    <ZoomableImage src={src} alt={alt} fill sizes="(min-width:1024px) 480px, 95vw"
      className="relative block aspect-[3/2] w-full cursor-zoom-in overflow-hidden rounded-[1.25rem]"
      imageClassName="object-cover transition duration-500 hover:scale-105"
    />
  );
}

function GalleryRow({ title, images, showCaptions = true }: { title?: string; images: string[][]; showCaptions?: boolean }) {
  return (
    <div>
      {title && <h3 className="mb-4 text-xl font-semibold">{title}</h3>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {images.map(([alt, src]) => (
          <figure key={src} className="first:col-span-2 sm:first:col-span-1">
            <Photo src={src} alt={alt} />
            {showCaptions && <figcaption className="mt-3 text-sm text-white/75">{alt}</figcaption>}
          </figure>
        ))}
      </div>
    </div>
  );
}

export default function FramePanelHomesPage() {
  return (
    <ProductLayout page={intro} productSectionNav={navigation}>
      <div className="min-w-0 space-y-14 leading-7 lg:pt-5 [&>section]:scroll-mt-24 [&>section]:space-y-6 lg:[&>section]:scroll-mt-8">
        <section id="applications">
          <Heading label="Сфери застосування">Рішення для бізнесу, громад і приватних замовників</Heading>
          <div className="grid gap-4 sm:grid-cols-2">
            {applications.map(([name, text], index) => (
              <article key={name} className={card}>
                <div className="mb-3 flex items-center gap-3">
                  <LineIcon name={icons[index]} className="h-9 w-9 shrink-0 text-[#f2994a]" />
                  <h3 className="text-lg font-bold leading-tight sm:text-xl">{name}</h3>
                </div>
                <p className="leading-6 text-white/80">{text}</p>
                {icons[index] === "community" && <Link className={link + " mt-4"} href="/modulni-budynky/dlya-gromad/">Рішення для громад →</Link>}
                {icons[index] === "community" && <ProjectContact className={link + " mt-4"} sourceCta="frame_community">Надіслати завдання для громади →</ProjectContact>}
              </article>
            ))}
          </div>
        </section>

        <section id="typical-projects">
          <Heading label="Проєкти каркасних будинків">Оберіть готовий проєкт або запропонуйте власний</Heading>
          <p className="max-w-3xl text-lg text-white/80">Порівняйте будинки за площею та кількістю спалень. Склад домокомплекту для обох моделей однаковий.</p>
          <div className="grid items-start gap-4 md:grid-cols-2">
            <Link href={project93Path} className="group flex flex-col overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#24272a]">
              <div className="relative aspect-[8/5]">
                <Image src={project93.heroImage} alt={project93.heroImageAlt} fill sizes="(min-width: 768px) 480px, 94vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105" />
              </div>
              <div className="flex flex-1 flex-col items-start gap-2 p-5 sm:p-6">
                <h3 className="text-2xl font-bold">Сімейний 93</h3>
                <p>93 м² · 3 спальні</p>
                <span className={link + " mt-auto pt-2"}>Переглянути проєкт →</span>
              </div>
            </Link>
            <Link href={project77Path} className="group order-first flex flex-col overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#24272a]">
              <div className="relative aspect-[8/5] overflow-hidden bg-white">
                <Image src={project77.heroImage} alt={project77.heroImageAlt}
                  fill sizes="(min-width: 768px) 480px, 94vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-[#1b1d1f]/78 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white backdrop-blur">
                  Візуалізація
                </span>
              </div>
              <div className="flex flex-1 flex-col items-start gap-2 p-5 sm:p-6">
                <h3 className="text-2xl font-bold">Каркасно-панельний будинок Сімейний 77 м²</h3>
                <p>77 м² · 2 спальні</p>
                <p className="text-sm leading-6 text-white/75">Дві спальні, кухня-вітальня, тераса й навіс для авто під спільним дахом.</p>
                <span className={link + " mt-auto pt-2"}>Переглянути проєкт →</span>
              </div>
            </Link>
            <article className={card + " flex items-start gap-4 md:col-span-2"}>
              <div className="space-y-3">
                <h3 className="text-2xl font-bold">Індивідуальний проєкт</h3>
                <p className="text-white/80">Надішліть план із розмірами. Інженер уточнить, які елементи можна виготовити на заводі.</p>
                <ProjectContact className={link} sourceCta="frame_individual">Надіслати проєкт →</ProjectContact>
              </div>
              <LineIcon name="blueprint" className="hidden h-16 w-16 shrink-0 text-[#f2994a] xl:block" />
            </article>
          </div>
        </section>

        <section id="specs" className="rounded-[30px] bg-[#eee9e1] p-5 text-[#1b1d1f] sm:p-9 [&_p:first-child]:text-[#93450b]">
          <Heading label="Специфікація">Що входить у домокомплект</Heading>
          <p>Склад домокомплекту однаковий для обох типових проєктів. <strong>Кожну панель маркуємо на заводі. Кріплення входять до домокомплекту.</strong> Нижче наведено приклади технічних рішень. Розміри панелей і матеріали фіксуємо у специфікації.</p>
          <div className="grid items-start gap-6 xl:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-4">
              <ZoomableImage src="/images/projects/panel-93/wall-assembly-visual.png" alt="Приклад будови зовнішньої стінової панелі" fill
                sizes="(min-width:1280px) 400px, 90vw" className="relative block aspect-[4/5] max-h-[30rem] w-full cursor-zoom-in overflow-hidden rounded-[1.25rem] bg-white" imageClassName="object-contain" />
              <details className="rounded-xl bg-white/70 p-4 text-sm leading-6">
                <summary className="cursor-pointer font-bold">Що позначено на схемі стіни</summary>
                <ol className="mt-3 list-decimal space-y-1 pl-6 marker:font-bold">
                  {project93.wallAssembly?.layers.map(({ number, text }) => <li key={number} value={Number(number)}>{text}</li>)}
                </ol>
                <p className="mt-3">Фундамент показано для пояснення вузла опирання стіни. Його облаштовує замовник або підрядник.</p>
              </details>
            </div>
            <dl className="divide-y divide-black/15">
              {specs.map(([name, feature, text]) => (
                <div key={name} className="py-3">
                  <dt className="text-lg font-bold">{name}</dt>
                  <dd className="my-1 font-semibold text-[#93450b]">{feature}</dd>
                  <dd className="text-sm leading-6 text-[#51493e]">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="rounded-2xl bg-white/70 p-5 sm:p-6">
            <h3 className="text-xl font-bold">Енергоефективність каркасно-панельного будинку</h3>
            <dl className="my-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt>Опір теплопередачі зовнішніх стін</dt>
                <dd className="text-2xl font-bold text-[#93450b]">5,95 м²·К/Вт</dd>
              </div>
              <div>
                <dt>Опір теплопередачі горищного перекриття</dt>
                <dd className="text-2xl font-bold text-[#93450b]">7,15 м²·К/Вт</dd>
              </div>
            </dl>
            <p className="text-sm leading-6">Чим вищий опір теплопередачі, тим менше тепла за однакових умов проходить крізь конструкцію.</p>
          </div>
          <p>Для зовнішніх стін погоджуємо фасадне оздоблення, вікна й двері. Покрівельне покриття та водостоки можна замовити додатково.</p>
          <Link className="font-semibold underline underline-offset-4" href="/derevyani-fermy-mzp/">Як TimberX виготовляє покрівельні ферми →</Link>
        </section>

        <section id="economics" aria-label="Переваги технології">
          <ul className="grid gap-5 md:grid-cols-3 md:gap-8">
            {benefits.map(([icon, title, text]) => (
              <li key={icon} className="flex gap-4 md:block">
                <LineIcon name={icon} className="h-10 w-10 shrink-0 text-[#f2994a] md:mb-3" />
                <div>
                  <strong className="text-xl">{title}</strong>
                  <p className="mt-1 text-base text-white/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="price" className={card}>
          <div className="grid gap-6 md:grid-cols-[3fr_2fr] md:items-center">
            <div>
              <Heading label="Вартість домокомплекту">Що входить у комерційну пропозицію?</Heading>
              <ul className="mt-5 space-y-2 leading-6">
                {quoteItems.map((item) => (
                  <li key={item} className="flex gap-3">
                    <span aria-hidden="true" className="font-bold text-[#f2994a]">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-base text-white/75">Для серійної забудови вкажіть кількість будинків кожної площі та графік поставок. Розрахуємо вартість кожної черги.</p>
              <Link href="/rishennia/dlya-budivelnykh-kompaniy/" className="mt-3 inline-block font-semibold text-[#ffab61] hover:underline">Постачання домокомплектів для забудовників →</Link>
            </div>
            <div className="border-t border-white/15 pt-5 text-center md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <p className="mx-auto mb-5 max-w-xs text-balance leading-6">
                <strong className="mb-3 block text-4xl font-bold text-[#ffab61] xl:text-5xl">24 години</strong>
                За цей час підготуємо пропозицію для типового проєкту на 77 або 93 м².
              </p>
              <EstimateQuizModal productInterest={direction} sourceCta="frame_price" buttonLabel="Отримати комерційну пропозицію" leelooEntryUrl={frameHomesLeelooSiteEntryUrl} />
            </div>
          </div>
          <p className="border-t border-white/15 pt-4 text-sm leading-5 text-white/75">Фундамент, монтаж і підключення мереж оплачуєте окремо за кошторисом вашого підрядника.</p>
        </section>

        <section id="cases" className="rounded-[2rem] bg-[#eee9e1]">
          <ProjectRealizationShowcase
            eyebrow="Монтаж і шефмонтаж"
            title="Як відбувається складання каркасно-панельного будинку"
            text="Будинок збирає замовник або його підрядник. За потреби інженер TimberX консультує бригаду щодо послідовності робіт і з’єднання елементів. На схемі показано приклад складання."
            sequence={assemblyPreview} photos={[]} videos={[]}
          >
            <div className="mt-6 grid gap-4 text-[#1b1d1f] sm:grid-cols-2">
              {assemblyRoles.map(({ title, items }) => (
                <div key={title} className="rounded-2xl border border-[#d8cdbc] bg-white/70 p-5">
                  <h3 className="text-xl font-bold">{title}</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-6 marker:text-[#ad530f]">
                    {items.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </ProjectRealizationShowcase>
        </section>

        <section id="built-projects">
          <Heading label="Реалізовані об’єкти">Каркасні будинки й об’єкти в процесі монтажу</Heading>
          <p className="max-w-3xl text-lg leading-8 text-white/85">TimberX працює вже 20 років. Один із наших перших проєктів — котеджне містечко «Золоті ключі» у Дніпрі. Його забудова розпочалася у 2000-х роках.</p>
          <GalleryRow title="Житлові будинки" images={homes} />
          <GalleryRow title="Офіс продаж для LaLaLend" images={building} showCaptions={false} />
        </section>

        <section id="gallery" className="rounded-[30px] bg-[#eee9e1] p-5 text-[#1b1d1f] sm:p-9 [&_p:first-child]:text-[#93450b]">
          <Heading label="Виробництво TimberX">Як виготовляємо домокомплект</Heading>
          <div className="grid items-start gap-7 md:grid-cols-2 xl:gap-10">
            <WorkshopGallery photos={production} />
            <div>
              <p className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">до 4 000 м² на місяць</p>
              <p className="mt-2 text-sm leading-6 text-[#51493e]">Загальна потужність виробництва ферм, каркасних та модульних будинків TimberX</p>
              <ol className="mt-5 border-t border-black/15">
                {workshopSteps.map(([title, copy], i) => (
                  <li key={title} className="flex items-baseline gap-3 border-b border-black/15 py-4 last:border-0 last:pb-0">
                    <span className="text-sm font-bold text-[#93450b]" aria-hidden="true">0{i + 1}</span>
                    <div>
                      <h3 className="text-lg font-bold leading-6">{title}</h3>
                      <p className="mt-1 text-sm leading-6 text-[#51493e]">{copy}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section id="process">
          <Heading label="Від запиту до монтажу">Як замовити домокомплект</Heading>
          <ol className="relative grid gap-8 md:grid-cols-2 xl:grid-cols-4 xl:gap-5">
            {steps.map(([icon, name, text], index) => (
              <li key={name} className="relative min-w-0 pl-16 before:absolute before:top-6 before:-bottom-14 before:left-6 before:w-px before:bg-[#f2994a]/30 last:before:hidden md:pl-0 md:before:hidden xl:text-center xl:before:left-1/2 xl:not-last:before:block xl:before:h-px xl:before:w-[calc(100%+1.25rem)]">
                <div className="absolute top-0 left-0 flex h-12 w-12 items-center justify-center rounded-[16px] border border-[#f2994a]/42 bg-[#1b1d1f] bg-linear-to-b from-[#f2994a]/22 to-[#f2994a]/8 text-[#f2994a] shadow-[0_18px_36px_rgba(242,153,74,0.12)] md:relative xl:mx-auto">
                  <div className="absolute inset-[5px] rounded-[11px] border border-[#f2994a]/18" />
                  <LineIcon name={icon} className="relative h-7 w-7" />
                </div>
                <div className="space-y-3 md:mt-6">
                  <p className="text-sm font-semibold tracking-[0.24em] text-[#A8A29A]">0{index + 1}</p>
                  <h3 className="font-['Montserrat',Arial,sans-serif] text-xl leading-tight font-bold sm:text-2xl">{name}</h3>
                  <p className="text-base leading-7 text-white/80">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="trust">
          <Heading label="Відповідальність TimberX">Гарантія на конструкції та технічний супровід</Heading>
          <div className="grid items-center gap-8 md:grid-cols-[1.18fr_0.82fr]">
            <div>
              <p className="mb-5 text-lg">Гарантійні умови фіксуємо в договорі.</p>
              <ul className="space-y-5 text-white/85">
                {guarantees.map(([name, text]) => (
                  <li key={name} className="flex items-start gap-3">
                    <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-[#F2994A]" />
                    <span><strong className="text-white">{name}</strong> {text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex min-w-0 justify-start md:justify-end">
              <div className="@container rounded border bg-[#25282B] group relative flex min-h-[20rem] w-full max-w-[32rem] flex-col overflow-hidden border-[#F2994A]/42 bg-[linear-gradient(180deg,rgba(242,153,74,0.24),rgba(242,153,74,0.1)_38%,rgba(37,40,43,0.98))] p-5 xl:p-8 shadow-[0_30px_80px_rgba(242,153,74,0.14)] transition duration-200 hover:-translate-y-1 hover:border-[#F2994A]/62 hover:shadow-[0_38px_96px_rgba(242,153,74,0.22)]">
                <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgba(242,153,74,0),rgba(242,153,74,0.78),rgba(242,153,74,0))]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(242,153,74,0.28),transparent_38%)] opacity-90 transition duration-200 group-hover:opacity-100" />
                <div className="relative flex h-full flex-col">
                  <div className="relative flex h-[4.75rem] w-[4.75rem] items-center justify-center rounded-[18px] border border-[#F2994A]/55 bg-[linear-gradient(180deg,rgba(242,153,74,0.3),rgba(242,153,74,0.12))] text-[#F2994A] shadow-[0_24px_52px_rgba(242,153,74,0.2)]">
                    <div className="absolute inset-[6px] rounded-[13px] border border-[#F2994A]/24" />
                    <LineIcon name="shield" className="relative h-11 w-11" />
                  </div>
                  <p className="mt-8 text-sm font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
                    Гарантії TimberX
                  </p>
                  <h3 className="mt-4 font-['Montserrat',Arial,sans-serif] text-[min(9.8cqw,2.35rem)] font-bold leading-[1.12] text-white">
                    ГАРАНТІЯ 10 РОКІВ НА КОНСТРУКЦІЇ
                  </h3>
                </div>
              </div>
            </div>
          </div>
        </section>

        <FaqSection items={questions.map((item, index) => index === 0 ? {
          ...item,
          answer: <>{item.answer} <Link className={link} href="/modulni-budynky/">Переглянути модульні будинки →</Link></>,
        } : item)} />

        <section id="cta" className={card + " bg-linear-to-br from-[#3d3026] to-[#202326]"}>
          <Heading label="Розрахунок">Отримайте попередній розрахунок домокомплекту</Heading>
          <p>За типовим проєктом підготуємо комерційну пропозицію протягом 24 годин. Вкажіть площу, кількість будинків, населений пункт і бажаний строк поставки. Для індивідуального розрахунку надішліть план із розмірами через Telegram або Email.</p>
          <blockquote className="border-l-2 border-[#f2994a] pl-5 text-white/75">
            <strong className="mb-1 block text-white">Приклад запиту</strong>
            Плануємо першу чергу з шести будинків у Київській області. Потрібні чотири комплекти по 77 м² і два по 93 м². Першу поставку плануємо у травні. Просимо окремо вказати вартість покрівельного покриття й доставки.
          </blockquote>
          <div className="flex flex-wrap items-center gap-5">
            <EstimateQuizModal productInterest={direction} sourceCta="frame_estimate" buttonLabel="Отримати розрахунок домокомплекту" leelooEntryUrl={frameHomesLeelooSiteEntryUrl} />
            <a className={link} href="tel:+380674121310">Зателефонувати +38 067 412 13 10</a>
          </div>
          <p>Креслення й технічне завдання можна надіслати через <ProjectContact className={link} sourceCta="frame_drawings">Telegram або Email</ProjectContact>.</p>
        </section>
      </div>
    </ProductLayout>
  );
}
