import type { Metadata } from "next";
import { EmailFailures } from "@/components/admin/email-failures";
import { isAdminAuthenticated } from "@/lib/admin/auth";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <>{await isAdminAuthenticated() && <EmailFailures />}{children}</>;
}
