import {
  buildSolutionSegmentMetadata,
  SolutionSegmentPage,
  type SolutionSegmentPageCopy,
} from "@/components/legacy-solution-segment";

const pageCopy: SolutionSegmentPageCopy = {
  breadcrumbLabel: "Для забудовників",
  heroEyebrow: "Модульні будинки для забудовників",
  heroTitle: "Модульні будинки для забудовників",
  metadataTitle: "Модульні будинки для забудовників | TimberX",
  metadataDescription:
    "Модульні будинки TimberX для житлових комплексів. Оберіть типові проєкти та узгодьте обсяг і строки постачання.",
  canonical: "/modulni-budynky/dlya-zhk/",
};

export const metadata = buildSolutionSegmentMetadata(pageCopy);

export default function ModularHomesForBuildersPage() {
  return <SolutionSegmentPage copy={pageCopy} />;
}
