import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { StructuredData } from "@/components/structured-data";
import { TypicalProjectCard } from "@/components/typical-projects";
import {
  buildBreadcrumbSchema,
  buildCollectionPageSchema,
  buildItemListSchema,
} from "@/lib/schema";
import { pageMetadata } from "@/lib/page-metadata";
import { getTypicalProjectHref, typicalProjects } from "@/lib/typical-projects";

const headingClass = "font-['Montserrat',_Arial,_sans-serif] font-bold";
const bodyClass = "font-['Inter',_Arial,_sans-serif]";

const frameProjectOrder = [
  "karkasno-panelnyi-budynok-77m",
  "panelno-modulnyi-budynok-93m",
];

const categories = [
  { label: "модульні будинки", href: "#modular-projects", isAvailable: true },
  { label: "каркасні будинки", href: "#frame-projects", isAvailable: true },
  { label: "готельні модулі", href: "#modular-projects", isAvailable: true },
  { label: "сервісні модулі", href: "#modular-projects", isAvailable: true },
  { label: "громадські об'єкти", href: "#modular-projects", isAvailable: true },
];

export const metadata: Metadata = pageMetadata({
  title: "Типові проєкти TimberX | Каталог будинків і модулів",
  description:
    "Загальний каталог типових проєктів TimberX: модульні та каркасні будинки, готельні й сервісні формати для B2B та B2G задач.",
  path: "/proekty/",
  image: "/images/projects/panel-93/image13.jpeg",
});

export default function ProjectsCatalogPage() {
  const visibleProjects = typicalProjects.filter(
    (project) => project.slug !== "blok-ohorony",
  );
  const modularProjects = visibleProjects.filter(
    (project) => project.category === "modular",
  );
  const frameProjects = visibleProjects.filter(
    (project) => project.category === "frame",
  ).sort((first, second) => {
    const firstIndex = frameProjectOrder.indexOf(first.slug);
    const secondIndex = frameProjectOrder.indexOf(second.slug);

    return (
      (firstIndex === -1 ? Number.MAX_SAFE_INTEGER : firstIndex) -
      (secondIndex === -1 ? Number.MAX_SAFE_INTEGER : secondIndex)
    );
  });
  const schemaProjects = visibleProjects
    .filter((project) => project.slug !== "blok-ohorony")
    .map((project) => ({
      name: project.title,
      path: getTypicalProjectHref(project),
      description: project.summary,
      image: project.heroImage,
    }));

  return (
    <>
      <StructuredData
        data={[
          buildBreadcrumbSchema([
            { name: "Головна", path: "/" },
            { name: "Проєкти", path: "/proekty/" },
          ]),
          buildCollectionPageSchema({
            name: "Типові проєкти TimberX",
            description:
              "Каталог типових проєктів TimberX для будинків і модулів.",
            path: "/proekty/",
            items: schemaProjects,
          }),
          buildItemListSchema(schemaProjects, "Типові проєкти TimberX"),
        ]}
      />
      <div className="min-h-screen bg-[#1b1d1f] text-white">
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src="/images/projects/modular-homes-community/modular-home-terrace.jpg"
            alt="Типові проєкти TimberX"
            fill
            priority
            className="object-cover object-[58%_center]"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-[#1B1D1F]/24" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,19,21,0.82)_0%,rgba(18,19,21,0.62)_32%,rgba(18,19,21,0.18)_66%,rgba(18,19,21,0.03)_100%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,18,20,0.02),rgba(17,18,20,0.08)_48%,rgba(17,18,20,0.48)_100%)]" />
        </div>

        <div className="relative z-20">
          <SiteHeader />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[88rem] px-4 pb-12 pt-4 md:px-6 md:pb-16 md:pt-8 lg:pb-24 lg:pt-16">
          <nav className={`${bodyClass} mb-6 flex flex-wrap items-center gap-2 text-sm text-white/58`}>
            <Link href="/" className="transition hover:text-white">
              Головна
            </Link>
            <span>/</span>
            <span className="text-white">Проєкти</span>
          </nav>

          <div className="max-w-5xl">
            <p className="mb-5 inline-flex max-w-full rounded-full border border-white/12 bg-white/6 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/78 shadow-[0_16px_30px_rgba(0,0,0,0.18)] backdrop-blur-sm sm:text-[11px] sm:tracking-[0.28em]">
              Каталог TimberX
            </p>
            <h1 className={`${headingClass} max-w-5xl text-[2.3rem] leading-[1.02] text-white sm:text-5xl lg:text-[4.2rem]`}>
              Типові проєкти будинків і модулів
            </h1>
            <p className={`${bodyClass} mt-6 max-w-4xl text-base leading-8 text-white/78 md:text-lg`}>
              Єдиний каталог базових форматів TimberX для девелоперів, громад,
              орендного бізнесу, котеджних містечок і сервісної інфраструктури.
              Тут зібрані модульні «Скаути», каркасні будинки та інші готові
              формати, які можна адаптувати під задачу замовника.
            </p>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-[88rem] px-4 py-12 md:px-6 md:py-16 lg:py-20">
        <section className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
          <aside className="lg:sticky lg:top-8">
            <div className="rounded-[1.75rem] border border-white/10 bg-[#17191b]/92 p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#f2994a]">
                Розділи каталогу
              </p>
              <div className="mt-5 flex flex-wrap gap-2 lg:flex-col">
                {categories.map((category) => (
                  <a
                    key={category.label}
                    href={category.href}
                    className={`rounded-full border px-3 py-2 text-sm ${
                      category.isAvailable
                        ? "border-[#f2994a]/36 bg-[#f2994a]/12 text-[#f4dfcf]"
                        : "border-white/10 bg-white/[0.04] text-white/62"
                    } transition hover:border-[#f2994a]/50 hover:bg-[#f2994a]/16 hover:text-white`}
                  >
                    {category.label}
                  </a>
                ))}
              </div>
              <div className="mt-6 rounded-[1.25rem] border border-[#f2994a]/24 bg-[#f2994a]/8 p-4">
                <p className={`${bodyClass} text-sm leading-6 text-[#f4dfcf]`}>
                  Порівняйте площі та планування будинків і модулів.
                  Відкрийте проєкт, щоб переглянути його характеристики й замовити розрахунок.
                </p>
              </div>
            </div>
          </aside>

          <div>
            <section id="modular-projects" className="scroll-mt-28">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#f2994a]">
                  Доступні зараз
                </p>
                <h2 className={`${headingClass} mt-3 text-3xl leading-tight text-white sm:text-4xl`}>
                  Модульні будинки
                </h2>
              </div>
              <Link
                href="/modulni-budynky/"
                className="text-sm font-semibold text-white/72 transition hover:text-[#f2994a]"
              >
                Про модульні будинки →
              </Link>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {modularProjects.map((project, index) => (
                <TypicalProjectCard key={project.slug} project={project} priority={index === 0} />
              ))}
            </div>
            </section>

            {frameProjects.length ? (
              <section id="frame-projects" className="mt-12 scroll-mt-28">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#f2994a]">
                      Новий напрям
                    </p>
                    <h2 className={`${headingClass} mt-3 text-3xl leading-tight text-white sm:text-4xl`}>
                      Каркасно-панельні будинки
                    </h2>
                  </div>
                  <Link
                    href="/karkasno-panelni-budynky/"
                    className="text-sm font-semibold text-white/72 transition hover:text-[#f2994a]"
                  >
                    Про каркасно-панельні будинки →
                  </Link>
                </div>

                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {frameProjects.map((project, index) => (
                    <TypicalProjectCard key={project.slug} project={project} priority={index === 0} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </section>
      </main>

      <div className="w-full bg-[#181b1d]">
        <div className="mx-auto w-full max-w-[88rem] px-4 md:px-6">
          <SiteFooter />
        </div>
      </div>
      </div>
    </>
  );
}
