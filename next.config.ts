import type { NextConfig } from "next";

import { PRODUCTION_URL } from "./src/lib/site";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    APP_URL: process.env.APP_URL ?? PRODUCTION_URL,
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization, Accept" },
        ],
      },
    ];
  },
};

export default nextConfig;
