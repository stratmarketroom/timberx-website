import type { Metadata } from "next";
import { absoluteUrl, siteLocale, siteName } from "./seo-config";
import { getSeoRobots, getSeoText } from "./seo-pages";

type PageDetails = {
  path: string;
  image: string;
};

export function pageMetadata({ path, image }: PageDetails): Metadata {
  const { title, description } = getSeoText(path);
  const images = [{ url: absoluteUrl(image), alt: title }];
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: getSeoRobots(path),
    openGraph: {
      type: "website",
      locale: siteLocale,
      siteName,
      url: absoluteUrl(path),
      title,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images,
    },
  };
}
