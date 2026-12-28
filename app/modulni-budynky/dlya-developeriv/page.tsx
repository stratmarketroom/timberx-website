import {
  buildSolutionSegmentMetadata,
  SolutionSegmentPage,
  type SolutionSegmentPageCopy,
} from "@/components/legacy-solution-segment";

const pageCopy: SolutionSegmentPageCopy = {
  breadcrumbLabel: "Для девелоперів",
  heroEyebrow: "Модульні будинки для девелоперів",
  heroTitle: "Модульні будинки для девелоперів",
  metadataTitle: "Модульні будинки для девелоперів | TimberX",
  metadataDescription:
    "Модульні будинки TimberX для серійної забудови. Порівняйте комплектації та отримайте розрахунок вартості партії.",
  canonical: "/modulni-budynky/dlya-developeriv/",
};

export const metadata = buildSolutionSegmentMetadata(pageCopy);

export default function ModularHomesForDevelopersPage() {
  return <SolutionSegmentPage copy={pageCopy} />;
}
