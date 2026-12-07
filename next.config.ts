import type { NextConfig } from "next";
import utmRedirects from "./config/utm-redirects.json";

const nextConfig: NextConfig = {
  trailingSlash: true,
  async redirects() {
    return utmRedirects.map((redirect) => ({
      ...redirect,
      permanent: false,
    }));
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
