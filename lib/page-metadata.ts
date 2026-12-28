import type { Metadata } from "next";
import { absoluteUrl, siteLocale, siteName } from "./seo-config";
import { getSeoRobots } from "./seo-pages";

type PageDetails = {
  path: string;
  title: string;
  description: string;
  image: string;
  shareDescription?: string;
  keywords?: string[];
};

export function pageMetadata({
  path, title, description, image, shareDescription = description, keywords,
}: PageDetails): Metadata {
  const images = [{ url: absoluteUrl(image), alt: title }];
  return {
    title,
    description,
    keywords,
    alternates: { canonical: path },
    robots: getSeoRobots(path),
    openGraph: {
      type: "website",
      locale: siteLocale,
      siteName,
      url: absoluteUrl(path),
      title,
      description: shareDescription,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: shareDescription,
      images,
    },
  };
}
