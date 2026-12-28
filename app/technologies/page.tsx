import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteHeader, SiteFooter, TimberXBrand } from "@/components/site-chrome";
import { LineIcon } from "@/components/home-visuals";
import { getSeoRobots } from "@/lib/seo-pages";
import { ProjectContact } from "@/components/lead-system/project-contact";
import { Gallery } from "./gallery";

const heroImage = "/images/production/hundegger-hero.webp";
const title = "Виробництво дерев’яних конструкцій у Білій Церкві | TimberX";
const description = "Покрівельні ферми, ЧПУ-обробка клеєного бруса, каркасні та модульні будинки. Виробничі потужності TimberX, обладнання та візит на завод.";
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/technologies/" },
  robots: getSeoRobots("/technologies/"),
  openGraph: { title, description, url: "/technologies/", images: [heroImage] },
};

const products = [
  ["developers", "/images/fermy-mzp/object-building-frame-1.jpg", "Покрівельні ферми", "/derevyani-fermy-mzp/", "Зібрані ферми на металозубчастих пластинах (МЗП) із маркуванням і схемою монтажу."],
  ["beam", "/images/glulam/curved-beam-installation.jpg", "Конструкції з клеєного бруса", "/kleyeni-konstruktsii/", "Балки, колони та стіновий брус із пазами й отворами під кріплення за кресленнями."],
  ["blueprint", "/images/projects/frame-buildings/assembly.jpg", "Каркасно-панельні будинки", "/karkasno-panelni-budynky/", "Домокомплекти з промаркованими стіновими панелями та кріпленнями для монтажу."],
  ["community", "/images/projects/modular-homes-community/modular-home-wood-facade.jpg", "Модульні будинки", "/modulni-budynky/", "Об’ємні модулі з погодженим рівнем оздоблення та комплектації."],
] as const;
const steps: [string, string, React.ReactNode?][] = [
  ["Проєктування", "У MiTek PAMIR розраховуємо ферми та їхні з’єднання. Для проєктування ферм також починаємо використовувати програму WOLF WIN від WOLF System. У cadwork створюємо 3D-моделі дерев’яних конструкцій і готуємо робочі креслення."],
  ["Обробка деревини", "На верстаті Hundegger нарізаємо заготовки під заданим кутом, фрезеруємо пази й свердлимо отвори під кріплення. Для однакових деталей у партії повторюємо ту саму програму обробки.", <Link key="zavodiv" href="/rishennia/dlya-zavodiv-ta-vyrobnytstv/" className="mt-3 inline-block font-semibold text-[#ffab61] hover:underline">Можливості для заводів та виробництв →</Link>],
  ["Заводське складання", "На лінії WEINMANN збираємо каркаси стін із прорізами під вікна й двері. Елементи покрівельних ферм фіксуємо на складальному столі та запресовуємо металозубчасті пластини в місцях з’єднань.", <Link key="budivelnykh" href="/rishennia/dlya-budivelnykh-kompaniy/" className="mt-3 inline-block font-semibold text-[#ffab61] hover:underline">Комплекти для будівельних компаній →</Link>],
  ["Контроль перед відвантаженням", "Звіряємо розміри готових конструкцій із кресленнями та перевіряємо комплектність партії. За маркуванням монтажна бригада визначає місце кожної ферми або панелі на об’єкті."],
];
const wrap = "mx-auto max-w-[88rem] px-4 md:px-6";
const label = "mb-3 text-xs font-bold tracking-[0.16em] text-[#F2994A] uppercase";
const heading = "text-balance font-['Montserrat',Arial,sans-serif] text-3xl font-bold leading-[1.1] md:text-[2.7rem]";
const button = "inline-flex min-h-13 items-center justify-center rounded-[10px] px-5 py-3 font-semibold transition ";
const primary = button + "bg-[#F2994A] text-[#1B1D1F] shadow-[0_18px_36px_rgba(242,153,74,0.28)] hover:-translate-y-0.5 hover:bg-[#de8232] hover:shadow-[0_22px_44px_rgba(242,153,74,0.34)]";
const secondary = button + "border border-white/18 bg-[rgba(255,255,255,0.04)] text-white hover:border-white/36 hover:bg-white/8";

export default function ProductionPage() {
  return (
    <>
      <main>
        <section className="relative isolate flex min-h-[85svh] flex-col bg-[#141517]">
          <Image src={heroImage} fill preload fetchPriority="high" quality={60} sizes="(min-width: 1024px) 65vw, 100vw" alt="Лінія обробки деревини Hundegger на виробництві TimberX" className="-z-20 object-cover object-[54%_top] lg:top-20! lg:h-[calc(100%-5rem)]! lg:[mask-image:linear-gradient(to_bottom,transparent,black_12%)] lg:ml-auto lg:w-[65%]!" />
          <div className="absolute inset-0 -z-10 bg-black/70 lg:bg-[linear-gradient(90deg,#141517_35%,rgba(20,21,23,.85)_43%,rgba(20,21,23,.12)_75%)] lg:bg-transparent" />
          <SiteHeader />
          <div className={wrap + " my-auto w-full py-12 lg:py-20"}>
            <p className={label}>Виробництво <span className="text-white"><TimberXBrand /></span></p>
            <h1 className="max-w-[790px] font-['Montserrat',Arial,sans-serif] text-[clamp(1.75rem,4.4vw,4.25rem)] leading-[1.05] font-bold">
              Виробництво дерев’яних конструкцій <span className="block text-[#F2994A]">у Білій Церкві</span>
            </h1>
            <p className="mt-6 max-w-[620px] leading-relaxed text-white/90 md:text-lg">
              Виготовляємо покрівельні ферми, конструкції з клеєного бруса, каркасно-панельні та модульні будинки. Можна замовити обробку окремих деталей або серію домокомплектів із постачанням за графіком будівництва.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <ProjectContact sourceCta="production_hero" className={primary}>Надіслати проєкт</ProjectContact>
              <a className={secondary} href="#products">Виробничі можливості ↓</a>
            </div>
            <div className="mt-9 grid max-w-[680px] grid-cols-3 gap-3 border-t border-white/20 pt-6">
              {([["factory","20 років","досвіду"],["projects","1 000+","реалізованих проєктів"],["globe","Біла Церква","виробнича база"]] as const).map(([icon, value, text]) => (
                <div key={value} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <LineIcon name={icon} className="size-9 shrink-0 text-[#F2994A] sm:size-11" />
                  <div><strong className="block text-sm sm:text-xl">{value}</strong><span className="block text-xs text-white/80 sm:text-sm">{text}</span></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="products" className={wrap + " py-14 md:py-20"}>
          <p className={label}>Напрями виробництва</p>
          <h2 className={heading}>Що ми виготовляємо</h2>
          <div className="mt-8 grid gap-4 min-[380px]:grid-cols-2 sm:gap-5 xl:grid-cols-4">
            {products.map(([icon, image, name, href, copy]) => (
              <Link key={href} href={href}
                className="group relative isolate row-span-4 grid min-h-[22rem] grid-rows-subgrid gap-y-0 overflow-hidden rounded-2xl border border-white/12 bg-[#25282b] p-4 transition duration-200 hover:border-[#F2994A]/45 focus-visible:outline-2 focus-visible:outline-[#F2994A] motion-safe:hover:-translate-y-1 sm:min-h-[25rem] sm:p-6">
                <Image src={image} alt="" fill quality={60} sizes="(min-width: 1280px) 25vw, (min-width: 380px) 50vw, 100vw"
                  className="-z-20 object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.04]" />
                <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(17,18,20,0.88)_0%,rgba(17,18,20,0.74)_28%,rgba(17,18,20,0.28)_62%,rgba(17,18,20,0.18)_100%)]" />
                <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(17,18,20,0.06),rgba(17,18,20,0.12)_42%,rgba(17,18,20,0.64)_100%)]" />
                <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#111214e6,transparent_72%)]" />
                <div className="mb-auto grid size-12 place-items-center rounded-xl border border-[#F2994A]/45 bg-[linear-gradient(180deg,rgba(242,153,74,0.24),rgba(242,153,74,0.09))] text-[#F2994A] sm:size-14">
                  <LineIcon name={icon} className="size-8 sm:size-9" />
                </div>
                <h3 className="mt-16 self-start text-base leading-tight font-bold text-white transition group-hover:text-[#F2994A] sm:text-2xl">{name}</h3>
                <p className="mt-3 mb-5 text-sm leading-relaxed text-white/90 sm:text-base">{copy}</p>
                <span className="self-end text-sm font-semibold text-[#F2994A]">Детальніше <span className="inline-block transition-transform group-hover:translate-x-1">→</span></span>
              </Link>
            ))}
          </div>
          <div className="my-9 grid gap-3 lg:grid-cols-[1fr_2fr] lg:gap-10">
            <h3 className="text-2xl font-bold">Виробництво за вашим проєктом</h3>
            <p className="leading-relaxed text-white/80">Обробляємо ваш брус на верстатах із ЧПУ та виготовляємо конструкції за робочими кресленнями. Для серійної забудови можемо стандартизувати кілька ваших проєктів і постачати комплекти окремо для кожної черги.</p>
          </div>
          <h3 className="sr-only">Строк розрахунку та виробничі потужності</h3>
          <dl className="grid divide-y divide-white/15 border-y border-white/15 py-2 text-center md:grid-cols-3 md:divide-x md:divide-y-0 md:py-7">
            {[
              ["24", "години", "Попередня модель та розрахунок після отримання вихідних даних"],
              ["до 200 м³", "на місяць", "Конструкції з клеєного бруса"],
              ["до 4 000 м²", "на місяць", "Сумарно для ферм, каркасних та модульних будинків"],
            ].map(([value, unit, text]) => (
              <div key={value} className="grid content-start gap-y-3 px-3 py-5 md:row-span-2 md:grid-rows-subgrid md:py-0 lg:px-5">
                <dt className="row-start-2 mx-auto max-w-[36ch] text-balance text-sm leading-snug text-white/80 lg:text-base">{text}</dt>
                <dd className="row-start-1 whitespace-nowrap font-bold text-[#F2994A]">
                  <span className="text-4xl leading-none md:text-[clamp(1.65rem,3.3vw,3rem)]">{value}</span>{" "}
                  <span className="text-base md:text-[clamp(.8rem,1.35vw,1.2rem)]">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={wrap + " pb-16 md:pb-24"}>
          <p className={label}>Технології та обладнання</p>
          <h2 className={heading}>Як забезпечуємо точність виробництва</h2>
          <div className="mt-9 grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
            <Gallery />
            <ol className="divide-y divide-white/10">
              {steps.map(([name, copy, more], i) => (
                <li key={name} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                  <span className="text-xl font-bold text-[#F2994A]">0{i+1}</span>
                  <div><h3 className="text-xl font-bold">{name}</h3><p className="mt-2 leading-relaxed text-white/75">{copy}</p>{more}</div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={wrap + " pb-16 md:pb-24"} aria-labelledby="resources">
          <p className={label}>Екологічність виробництва</p>
          <h2 id="resources" className={heading}>Раціональне використання природних ресурсів</h2>
          <div className="relative isolate mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#18191b] px-5 py-8 sm:px-10 sm:py-12">
            <Image src="/images/production/timber-stack.jpg" alt="" fill sizes="(min-width: 1440px) 1360px, 100vw"
              className="-z-20 object-cover object-[center_45%]" />
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(17,18,20,.96),rgba(17,18,20,.84)_52%,rgba(17,18,20,.26))] max-md:bg-black/40" />
            <p className="whitespace-nowrap text-left text-[clamp(1rem,6.1vw,2rem)] leading-tight font-bold text-[#F2994A] sm:text-[clamp(2rem,4.2vw,3.8rem)]">
              1 м³ деревини ≈ 1 <span className="sm:hidden">т</span><span className="hidden sm:inline">тонна</span> CO<sub className="text-[65%]">2</sub>
            </p>
            <p className="mt-4 max-w-xl text-balance text-left text-sm leading-relaxed text-white/90 sm:text-base">
              У перерахунку на вуглець, збережений у дерев’яних конструкціях.
            </p>
          </div>
          <dl className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              ["Відновлювана сировина", "Використовуємо деревину як основний конструкційний матеріал."],
              ["Оптимізація розкрою", "За інженерними розрахунками плануємо розкрій деревини на верстатах із ЧПУ."],
              ["Мінімізація відходів", "Виготовляємо панелі з прорізами під вікна й двері, тож на будмайданчику залишається менше обрізків."],
            ].map(([name, copy]) => (
              <div key={name} className="border-l-2 border-[#F2994A] pl-5">
                <dt className="text-xl font-bold">{name}</dt>
                <dd className="mt-2 leading-relaxed text-white/75">{copy}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-[#25282B]">
          <div className={wrap + " grid gap-y-6 py-12 md:grid-cols-[1.6fr_1fr] md:gap-x-14 md:py-16"}>
            <div className="md:self-end">
              <p className={label}>Запрошення на виробництво</p>
              <h2 className={heading}>Відвідайте <TimberXBrand /> і побачте все на власні очі</h2>
            </div>
            <Image src="/images/production/oleksandr-khomenko.webp" width={960} height={1280} sizes="(min-width: 768px) 36vw, 100vw" alt="Олександр Хоменко, директор TimberX, на виробництві" className="mx-auto w-full max-w-[440px] rounded-2xl md:col-start-2 md:row-start-1 md:row-span-2 md:self-center" />
            <div className="md:col-start-1 md:row-start-2">
              <blockquote className="mb-6 max-w-[670px] space-y-4 leading-relaxed text-white/85 lg:text-lg">
                <p>Запрошую вас до Білої Церкви. Покажемо, як ми обробляємо деревину, збираємо ферми та виготовляємо стінові панелі.</p>
                <p>Якщо маєте план або креслення, візьміть їх із собою. Разом з інженерами розберемо ваш проєкт і визначимо, які роботи виконаємо на заводі, а які — ваша бригада на будмайданчику. Для кожної черги будівництва обговоримо строки постачання.</p>
              </blockquote>
              <p className="border-l-2 border-[#F2994A] pl-4"><strong className="block text-lg">Олександр Хоменко</strong>Директор <TimberXBrand /></p>
              <p className="mt-6 text-sm text-white/75">Відвідування за попередньою домовленістю.</p>
              <div className="mt-6 flex flex-col gap-3 lg:flex-row">
                <a className={primary} href="tel:+380674121310">Домовитися про візит</a>
                <ProjectContact sourceCta="production_project" className={secondary}>Надіслати проєкт</ProjectContact>
              </div>
            </div>
          </div>
        </section>
      </main>
      <div className="bg-[#181b1d]">
        <div className={wrap + " lg:[&>footer>div:first-child]:grid-cols-[1fr_2.5fr_1.5fr] lg:[&>footer>div:first-child]:gap-6 [&_footer]:[overflow-wrap:anywhere]"}>
          <SiteFooter highlightBrand />
        </div>
      </div>
    </>
  );
}
