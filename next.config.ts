import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,

  serverExternalPackages: [
    "pdf-parse",
    "@napi-rs/canvas",
  ],
};

export default nextConfig;
