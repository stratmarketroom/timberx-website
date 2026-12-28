import type { IconName } from "../components/home-visuals";

export const audiences: Array<{
  title: string;
  description: string;
  facts: string[];
  href: string;
  icon: IconName;
  imageSrc: string;
  imageClassName: string;
  overlayClassName: string;
}> = [
  {
    title: "Будівельні компанії, забудовники, девелопери та генпідрядники",
    description:
      "Готові інженерні конструкції для окремих об’єктів, серійного будівництва та довгострокової кооперації.",
    facts: ["Ферми, брус і модулі", "Окремі та серійні об’єкти", "Прогнозовані строки"],
    href: "/rishennia/dlya-budivelnykh-kompaniy/",
    icon: "projects",
    imageSrc: "/images/audiences/audience-developers.jpg",
    imageClassName: "object-[50%_50%]",
    overlayClassName:
      "bg-[linear-gradient(90deg,rgba(17,18,20,0.88)_0%,rgba(17,18,20,0.74)_28%,rgba(17,18,20,0.28)_62%,rgba(17,18,20,0.18)_100%)]",
  },
  {
    title: "Заводи та виробничі підприємства",
    description:
      "Виробнича кооперація, обробка матеріалу й виготовлення деталей або готових конструкцій.",
    facts: ["ЧПУ-обробка", "Матеріал наш або замовника", "Разові та серійні замовлення"],
    href: "/rishennia/dlya-zavodiv-ta-vyrobnytstv/",
    icon: "factory",
    imageSrc: "/images/audiences/audience-general-contractors.jpg",
    imageClassName: "object-[56%_42%]",
    overlayClassName:
      "bg-[linear-gradient(90deg,rgba(17,18,20,0.9)_0%,rgba(17,18,20,0.78)_30%,rgba(17,18,20,0.36)_64%,rgba(17,18,20,0.24)_100%)]",
  },
  {
    title: "Будівельні та покрівельні бригади",
    description:
      "Марковані комплекти, підготовлені до швидкого та передбачуваного складання на об’єкті.",
    facts: ["Модель і розрахунок", "Схеми та маркування", "Ферми за 7–14 робочих днів"],
    href: "/rishennia/dlya-bryhad/",
    icon: "contractor",
    imageSrc: "/images/audiences/audience-builders.jpg",
    imageClassName: "object-[56%_48%]",
    overlayClassName:
      "bg-[linear-gradient(90deg,rgba(17,18,20,0.94)_0%,rgba(17,18,20,0.82)_34%,rgba(17,18,20,0.34)_66%,rgba(17,18,20,0.2)_100%)]",
  },
  {
    title: "Громади та проєкти відбудови",
    description:
      "Покрівельні, модульні та каркасні рішення для громад, комунальних установ і пошкоджених об’єктів.",
    facts: ["Відновлення покрівель", "Модульні об’єкти", "Каркасні домокомплекти"],
    href: "/modulni-budynky/dlya-gromad/",
    icon: "community",
    imageSrc: "/images/audiences/audience-communities.jpg",
    imageClassName: "object-[52%_52%]",
    overlayClassName:
      "bg-[linear-gradient(90deg,rgba(17,18,20,0.9)_0%,rgba(17,18,20,0.76)_28%,rgba(17,18,20,0.3)_62%,rgba(17,18,20,0.18)_100%)]",
  },
];
