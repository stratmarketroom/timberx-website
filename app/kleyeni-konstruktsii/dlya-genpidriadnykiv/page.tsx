import {
  buildSolutionSegmentMetadata,
  SolutionSegmentPage,
  type SolutionSegmentPageCopy,
} from "../../modulni-budynky/dlya-gromad/page";

const pageCopy: SolutionSegmentPageCopy = {
  breadcrumbLabel: "Для генпідрядників",
  heroEyebrow: "Клеєні конструкції для генпідрядників",
  heroTitle: "Клеєні конструкції для генпідрядників",
  metadataTitle: "Клеєні конструкції для генпідрядників | TimberX",
  metadataDescription:
    "Клеєні дерев’яні конструкції для генпідрядників. Передайте креслення або специфікацію для розрахунку вартості й строків виготовлення.",
  canonical: "/kleyeni-konstruktsii/dlya-genpidriadnykiv/",
};

export const metadata = buildSolutionSegmentMetadata(pageCopy);

export default function GlulamForGeneralContractorsPage() {
  return <SolutionSegmentPage copy={pageCopy} />;
}
