import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Where the Express server listens; the browser only ever calls /api on this site.
const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Proxies /api/* to the server so its auth cookies are first-party (PRD, Sessions)
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin()(nextConfig);
