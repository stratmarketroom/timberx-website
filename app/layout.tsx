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
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "TimberX | Покрівельні ферми та дерев'яні конструкції",
  description:
    "Проєктування і виробництво покрівельних ферм, обробка клеєного бруса, модульні та каркасні рішення для бізнесу й громад в Україні та ЄС.",
  applicationName: siteName,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: siteLocale,
    url: siteUrl,
    siteName,
    title: "TimberX | Покрівельні ферми та дерев'яні конструкції",
    description:
      "Покрівельні ферми, обробка клеєного бруса, модульні та каркасні рішення для бізнесу й громад. Виробництво в Україні, поставки в Україну та ЄС.",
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
    title: "TimberX | Покрівельні ферми та дерев'яні конструкції",
    description:
      "Покрівельні ферми, обробка клеєного бруса, модульні та каркасні рішення для бізнесу й громад в Україні та ЄС.",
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
