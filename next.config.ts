import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted on Linux via Docker (docs/PLAN.md §2).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
