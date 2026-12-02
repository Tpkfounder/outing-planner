import type { NextConfig } from "next";

// Static site for GitHub Pages (spec 3a). NEXT_PUBLIC_BASE_PATH is "/outing-planner" in the
// Pages build (set by .github/workflows/pages.yml) and empty locally.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true, // /plan/ → plan/index.html, which GitHub Pages serves directly
  images: { unoptimized: true },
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
