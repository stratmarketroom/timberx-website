import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  trailingSlash: true,
  async redirects() {
    return [
      {
        source: "/fb",
        destination: "/?utm_source=facebook&utm_medium=organic_social&utm_campaign=profile",
        permanent: false,
      },
      {
        source: "/ig",
        destination: "/?utm_source=instagram&utm_medium=organic_social&utm_campaign=profile",
        permanent: false,
      },
      {
        source: "/li",
        destination: "/?utm_source=linkedin&utm_medium=organic_social&utm_campaign=profile",
        permanent: false,
      },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
