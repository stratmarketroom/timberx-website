import type { NextConfig } from "next";
import utmRedirects from "./config/utm-redirects.json";

const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.google-analytics.com https://*.google-analytics.com",
  "font-src 'self' data:",
  "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicyReportOnly },
];

const privateHeaders = [{ key: "Cache-Control", value: "no-store, max-age=0" }];

const nextConfig: NextConfig = {
  trailingSlash: true,
  poweredByHeader: false,
  images: { qualities: [60, 75] },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/api/:path*", headers: privateHeaders },
      { source: "/d/:path*", headers: privateHeaders },
      { source: "/documents/:path*", headers: privateHeaders },
    ];
  },
  async redirects() {
    const legacyAudiences = [
      "/modulni-budynky/dlya-developeriv/",
      "/modulni-budynky/dlya-zhk/",
      "/kleyeni-konstruktsii/dlya-genpidriadnykiv/",
    ];
    const campaigns = utmRedirects.map((redirect) => ({
      ...redirect,
      permanent: false,
    }));
    return [
      ...legacyAudiences.map((source) => ({
        source,
        destination: "/rishennia/dlya-budivelnykh-kompaniy/",
        permanent: true,
      })),
      ...campaigns,
    ];
  },
  async rewrites() {
    return [{ source: "/d/:token", destination: "/documents/:token" }];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
