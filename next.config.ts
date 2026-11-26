import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // 재직증명서 글자 읽기(src/lib/pdf-facts.ts). 번들하지 않고 node_modules에서 그대로 불러온다.
  serverExternalPackages: ["pdfjs-dist"],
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
