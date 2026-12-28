import type { Metadata } from "next";
import { absoluteUrl } from "./seo-config";

export type SeoPageStatus = "indexable" | "noindex" | "draft/placeholder" | "deprecated";

export type SeoPageSection =
  | "home"
  | "core"
  | "segment"
  | "cases"
  | "projects"
  | "geo"
  | "faq"
  | "guide"
  | "service";

export type SeoPage = {
  path: string;
  title: string;
  description: string;
  section: SeoPageSection;
  cluster: string;
  status: SeoPageStatus;
  priority: number;
};

const noindexFollowRobots = {
  index: false,
  follow: true,
  googleBot: {
    index: false,
    follow: true,
  },
} satisfies Metadata["robots"];

const noindexNofollowRobots = {
  index: false,
  follow: false,
  googleBot: {
    index: false,
    follow: false,
  },
} satisfies Metadata["robots"];

export const seoPages: SeoPage[] = [
  {
    path: "/",
    title: "Покрівельні ферми та клеєний брус від виробника | TimberX",
    description:
      "Виготовляємо покрівельні ферми й клеєний брус, обробляємо деревину на ЧПУ. Модульні будинки та каркасні домокомплекти для бізнесу й громад в Україні та ЄС.",
    section: "home",
    cluster: "Головна",
    status: "indexable",
    priority: 1,
  },
  {
    path: "/modulni-budynky/",
    title: "Модульні будинки від виробника | TimberX",
    description:
      "Виготовляємо модульні будинки для житлових і туристичних проєктів за 30–60 днів. Оберіть планування та комплектацію. Монтаж виконує замовник або його підрядник.",
    section: "core",
    cluster: "Модульні будинки",
    status: "indexable",
    priority: 1,
  },
  {
    path: "/derevyani-fermy-mzp/",
    title: "Покрівельні ферми з металозубчастими пластинами | TimberX",
    description:
      "Дерев’яні покрівельні ферми на МЗП. Модель і попередній розрахунок вартості за 24 години після отримання необхідних даних. Виробництво за 7–14 робочих днів.",
    section: "core",
    cluster: "Ферми з металозубчатими пластинами",
    status: "indexable",
    priority: 1,
  },
  {
    path: "/karkasno-panelni-budynky/",
    title: "Каркасно-панельні будинки та домокомплекти | TimberX",
    description:
      "Каркасно-панельні будинки 77 і 93 м² від TimberX. Заводська готовність домокомплекту — 60%. Комерційна пропозиція за типовим проєктом протягом 24 годин.",
    section: "core",
    cluster: "Каркасно-панельні будинки",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/kleyeni-konstruktsii/",
    title: "Клеєний брус, балки та гнутоклеєні конструкції від виробника | TimberX",
    description:
      "Виробництво клеєного бруса від 39 000 грн/м³. Балки, колони, гнутоклеєні конструкції, домокомплекти, ЧПУ-обробка та виробничий субпідряд TimberX.",
    section: "core",
    cluster: "Клеєні конструкції",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/rishennia/dlya-zavodiv-ta-vyrobnytstv/",
    title: "Виробничий субпідряд у деревообробці | TimberX",
    description:
      "Виготовлення дерев’яних конструкцій і комплектуючих для підприємств. Власне виробництво клеєного бруса, ЧПУ-обробка, разові та серійні замовлення.",
    section: "segment",
    cluster: "Заводи та виробничі підприємства",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/rishennia/dlya-bryhad/",
    title: "Покрівельні ферми та комплекти для бригад | TimberX",
    description:
      "Готові дерев’яні ферми з маркуванням і схемами монтажу, клеєний брус з ЧПУ-обробкою та каркасні домокомплекти для будівельних і покрівельних бригад.",
    section: "segment",
    cluster: "Будівельні та покрівельні бригади",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/rishennia/dlya-budivelnykh-kompaniy/",
    title: "Дерев’яні конструкції для будівельних компаній | TimberX",
    description:
      "Виробництво покрівельних ферм, клеєного бруса та домокомплектів для забудовників і генпідрядників. Окремі об’єкти та серійне постачання в Україні та ЄС.",
    section: "segment",
    cluster: "Будівельні компанії",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/dlya-gromad/",
    title: "Покрівельні ферми та модульні будинки для громад | TimberX",
    description:
      "Виготовляємо ферми для нових покрівель і відновлення дахів, модульні будинки та каркасні домокомплекти для громад. Розрахунок вартості й постачання за адресами.",
    section: "segment",
    cluster: "Громади та проєкти відбудови",
    status: "indexable",
    priority: 1,
  },
  {
    path: "/modulni-budynky/dlya-developeriv/",
    title: "Модульні будинки для девелоперів",
    description:
      "Сегментна сторінка для девелоперів, які шукають модульні рішення TimberX.",
    section: "segment",
    cluster: "Модульні будинки / Девелопери",
    status: "noindex",
    priority: 3,
  },
  {
    path: "/modulni-budynky/dlya-zhk/",
    title: "Модульні будинки для ЖК",
    description:
      "Сегментна сторінка для житлових комплексів і серійної забудови на базі TimberX.",
    section: "segment",
    cluster: "Модульні будинки / ЖК",
    status: "noindex",
    priority: 3,
  },
  {
    path: "/kleyeni-konstruktsii/dlya-genpidriadnykiv/",
    title: "Клеєні конструкції для генпідрядників",
    description:
      "Сегментна сторінка для генпідрядників, які працюють зі складними інженерними конструкціями.",
    section: "segment",
    cluster: "Клеєні конструкції / Генпідрядники",
    status: "noindex",
    priority: 3,
  },
  {
    path: "/kleyeni-konstruktsii/dlya-biznesu/",
    title: "Клеєні конструкції для бізнесу",
    description:
      "Сегментна сторінка для комерційних і виробничих об'єктів на основі клеєних конструкцій.",
    section: "segment",
    cluster: "Клеєні конструкції / Бізнес",
    status: "draft/placeholder",
    priority: 4,
  },
  {
    path: "/derevyani-fermy-mzp/dlya-zhk/",
    title: "Ферми з металозубчатими пластинами для ЖК",
    description:
      "Сегментна сторінка для житлових комплексів, де потрібні ферми з металозубчатими пластинами TimberX.",
    section: "segment",
    cluster: "Ферми з металозубчатими пластинами / ЖК",
    status: "draft/placeholder",
    priority: 4,
  },
  {
    path: "/cases/",
    title: "Кейси TimberX | Ферми, клеєний брус і модульні рішення",
    description:
      "Понад 1000 реалізованих проєктів TimberX у різних напрямах: ферми, клеєний брус, модульні та каркасні будинки для бізнесу й громад.",
    section: "cases",
    cluster: "Кейси",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/proekty/",
    title: "Проєкти каркасних і модульних будинків | TimberX",
    description:
      "Порівняйте каркасно-панельні будинки «Сімейний» 77 і 93 м² та модульні проєкти TimberX. Перегляньте планування й комплектацію та замовте розрахунок вартості.",
    section: "projects",
    cluster: "Типові проєкти TimberX",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/",
    title: "Каталог проєктів модульних будинків | TimberX",
    description:
      "Модульні будинки Skaut 25, Skaut 35, Skaut 50, Scandi 80 та проєкт «Мініготель». Порівняйте планування й комплектацію та замовте розрахунок вартості.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/modulnyi-budynok-25m/",
    title: "Модульний будинок Skaut 25 | Проєкт TimberX",
    description:
      "Компактний будинок із критою терасою для дачі, бази відпочинку або серійного заміського формату.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти / Skaut 25",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/skaut-50/",
    title: "Модульний будинок Skaut 50 | Проєкт TimberX",
    description:
      "Розширений будинок лінійки Skaut із трьома спальнями, кухнею-вітальнею і двома терасами.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти / Skaut 50",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/modulnyi-budynok-35m/",
    title: "Модульний будинок Skaut 35 | Проєкт TimberX",
    description:
      "Компактний модульний будинок із трьома спальнями, кухнею-вітальнею, санвузлом і двома терасами.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти / Skaut 35",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/modulnyi-budynok-70m-plus/",
    title: "Модульний будинок Scandi 80 | Проєкт TimberX",
    description:
      "Повноцінний модульний будинок із двома спальнями, кухнею-вітальнею, ванною кімнатою і широкою терасою.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти / Scandi 80",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/hotelnyi-modul/",
    title: "Модульний мініготель на 4 номери | Проєкт TimberX",
    description:
      "Модульний мініготель на 4 автономні номери для придорожнього сервісу, баз відпочинку та серійного номерного фонду.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти / Мініготель",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/proekty/karkasno-panelnyi-budynok-77m/",
    title: "Каркасно-панельний будинок «Сімейний» 77 м² | TimberX",
    description:
      "Одноповерховий будинок «Сімейний» 77 м² із двома спальнями, терасою та навісом для авто. Перегляньте планування, склад домокомплекту й замовте розрахунок.",
    section: "projects",
    cluster: "Каркасно-панельні будинки / Типові проєкти / 77 м²",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/proekty/panelno-modulnyi-budynok-93m/",
    title: "Каркасно-панельний будинок «Сімейний» 93 м² | TimberX",
    description:
      "Будинок «Сімейний» 93 м² із трьома спальнями, кухнею-вітальнею та двома санвузлами. Планування й комплектація для окремих об’єктів і серійної забудови.",
    section: "projects",
    cluster: "Каркасно-панельні будинки / Типові проєкти / 93 м²",
    status: "indexable",
    priority: 2,
  },
  {
    path: "/modulni-budynky/proekty/blok-ohorony/",
    title: "Блок охорони | Типовий проєкт TimberX",
    description:
      "Швидкий сервісний модуль для ЖК, котеджних містечок, виробництв, складів і громадських об'єктів.",
    section: "projects",
    cluster: "Модульні будинки / Типові проєкти / Блок охорони",
    status: "noindex",
    priority: 4,
  },
  {
    path: "/modulni-budynky/faq/",
    title: "FAQ про модульні будинки | TimberX",
    description:
      "Часті запитання про модульні будинки TimberX: строки, вартість, комплектація, гарантії, робота з девелоперами та громадами.",
    section: "faq",
    cluster: "Модульні будинки / FAQ",
    status: "indexable",
    priority: 3,
  },
  {
    path: "/contacts/",
    title: "Контакти TimberX | Офіс у Житомирі, виробництво в Білій Церкві",
    description:
      "Адреси й телефони TimberX. Звертайтеся щодо покрівельних ферм, виробництва й обробки клеєного бруса, модульних будинків та каркасних домокомплектів.",
    section: "service",
    cluster: "Службові сторінки",
    status: "indexable",
    priority: 3,
  },
  {
    path: "/modulni-budynky/kyiv/",
    title: "Модульні будинки в Києві",
    description: "GEO-сторінка для модульних будинків TimberX у Києві.",
    section: "geo",
    cluster: "Модульні будинки / Київ",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/modulni-budynky/dnipro/",
    title: "Модульні будинки в Дніпрі",
    description: "GEO-сторінка для модульних будинків TimberX у Дніпрі.",
    section: "geo",
    cluster: "Модульні будинки / Дніпро",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/modulni-budynky/lviv/",
    title: "Модульні будинки у Львові",
    description: "GEO-сторінка для модульних будинків TimberX у Львові.",
    section: "geo",
    cluster: "Модульні будинки / Львів",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/kleyeni-konstruktsii/kyiv/",
    title: "Клеєні конструкції в Києві",
    description: "GEO-сторінка для клеєних конструкцій TimberX у Києві.",
    section: "geo",
    cluster: "Клеєні конструкції / Київ",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/kleyeni-konstruktsii/dnipro/",
    title: "Клеєні конструкції в Дніпрі",
    description: "GEO-сторінка для клеєних конструкцій TimberX у Дніпрі.",
    section: "geo",
    cluster: "Клеєні конструкції / Дніпро",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/kleyeni-konstruktsii/faq/",
    title: "FAQ про клеєні конструкції",
    description: "Часті запитання про клеєні конструкції TimberX.",
    section: "faq",
    cluster: "Клеєні конструкції / FAQ",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/derevyani-fermy-mzp/faq/",
    title: "FAQ про ферми з металозубчатими пластинами",
    description: "Часті запитання про дерев'яні ферми з металозубчатими пластинами TimberX.",
    section: "faq",
    cluster: "Ферми з металозубчатими пластинами / FAQ",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/karkasno-panelni-budynky/faq/",
    title: "FAQ про каркасно-модульні будинки",
    description: "Часті запитання про каркасно-модульні будинки TimberX.",
    section: "faq",
    cluster: "Каркасно-модульні будинки / FAQ",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/modulni-budynky/dlya-vpo/",
    title: "Модульні будинки для ВПО",
    description:
      "Long-tail сторінка для рішень TimberX у проєктах тимчасового та соціального розміщення.",
    section: "guide",
    cluster: "Модульні будинки / ВПО",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/kleyeni-konstruktsii/dlya-skladiv/",
    title: "Клеєні конструкції для складів",
    description:
      "Long-tail сторінка для складських і логістичних об'єктів на основі клеєних конструкцій.",
    section: "guide",
    cluster: "Клеєні конструкції / Склади",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/modulni-budynky/guide/",
    title: "Гайд по модульних будинках",
    description: "Контентний гайд для кластеру модульних будинків TimberX.",
    section: "guide",
    cluster: "Модульні будинки / Guide",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/kleyeni-konstruktsii/guide/",
    title: "Гайд по клеєних конструкціях",
    description: "Контентний гайд для кластеру клеєних конструкцій TimberX.",
    section: "guide",
    cluster: "Клеєні конструкції / Guide",
    status: "draft/placeholder",
    priority: 5,
  },
  {
    path: "/technologies/",
    title: "Виробництво дерев’яних конструкцій у Білій Церкві | TimberX",
    description:
      "Покрівельні ферми, ЧПУ-обробка клеєного бруса, каркасні та модульні будинки. Виробничі потужності TimberX, обладнання та візит на завод.",
    section: "service",
    cluster: "Службові сторінки",
    status: "indexable",
    priority: 5,
  },
  {
    path: "/modulni-budynky/cases/",
    title: "Кейси модульних будинків",
    description:
      "Застарілий продуктовий case-URL. Поточна сторінка кейсів: /cases/.",
    section: "cases",
    cluster: "Deprecated / Кейси",
    status: "deprecated",
    priority: 9,
  },
  {
    path: "/modulni-budynky/cases/kyiv/",
    title: "Кейс модульних будинків у Києві",
    description:
      "Застарілий продуктовий case-URL. Поточна сторінка кейсів: /cases/.",
    section: "cases",
    cluster: "Deprecated / Кейси",
    status: "deprecated",
    priority: 9,
  },
  {
    path: "/kleyeni-konstruktsii/cases/",
    title: "Кейси клеєних конструкцій",
    description:
      "Застарілий продуктовий case-URL. Поточна сторінка кейсів: /cases/.",
    section: "cases",
    cluster: "Deprecated / Кейси",
    status: "deprecated",
    priority: 9,
  },
  {
    path: "/derevyani-fermy-mzp/cases/",
    title: "Кейси ферм з металозубчатими пластинами",
    description:
      "Застарілий продуктовий case-URL. Поточна сторінка кейсів: /cases/.",
    section: "cases",
    cluster: "Deprecated / Кейси",
    status: "deprecated",
    priority: 9,
  },
];

export function normalizeSeoPath(path: string) {
  if (path === "/") {
    return "/";
  }

  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return cleanPath.endsWith("/") ? cleanPath : `${cleanPath}/`;
}

export const seoPageMap = new Map(
  seoPages.map((page) => [normalizeSeoPath(page.path), page]),
);

export function findSeoPage(path: string) {
  return seoPageMap.get(normalizeSeoPath(path));
}

export function getSeoText(path: string) {
  const page = findSeoPage(path);
  if (!page) throw new Error(`Missing SEO metadata for ${path}`);
  return { title: page.title, description: page.description };
}

export function getSeoRobots(path: string): Metadata["robots"] | undefined {
  const page = findSeoPage(path);

  if (!page || page.status === "indexable") {
    return undefined;
  }

  if (page.status === "noindex") {
    return noindexFollowRobots;
  }

  return noindexNofollowRobots;
}

export function isSeoIndexable(path: string) {
  return findSeoPage(path)?.status === "indexable";
}

export const indexableSeoPages = seoPages.filter(
  (page) => page.status === "indexable",
);

export const nonIndexableSeoPages = seoPages.filter(
  (page) => page.status !== "indexable",
);

export function getSeoCanonical(path: string) {
  return absoluteUrl(normalizeSeoPath(path));
}
