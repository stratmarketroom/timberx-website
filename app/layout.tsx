import type { Metadata } from "next";
import { GoogleAnalytics } from "@/components/google-analytics";
import { AttributionCapture } from "@/components/lead-system/attribution-capture";
import { StructuredData } from "@/components/structured-data";
import {
  absoluteUrl,
  defaultOgImage,
  siteLocale,
  siteName,
  siteUrl,
} from "@/lib/seo-config";
import { getRootStructuredData } from "@/lib/structured-data";
import { getSeoText } from "@/lib/seo-pages";
import "./globals.css";

const homeSeo = getSeoText("/");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  ...homeSeo,
  applicationName: siteName,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: siteLocale,
    url: siteUrl,
    siteName,
    ...homeSeo,
    images: [
      {
        url: absoluteUrl(defaultOgImage),
        width: 1200,
        height: 630,
        alt: "Покрівельні ферми та дерев'яні конструкції TimberX",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    ...homeSeo,
    images: [absoluteUrl(defaultOgImage)],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <AttributionCapture />
        <GoogleAnalytics />
        <StructuredData data={getRootStructuredData()} />
        {children}
      </body>
    </html>
  );
}
