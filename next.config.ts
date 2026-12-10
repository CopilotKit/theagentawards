import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Database drivers load their own files at run time: leave them unbundled.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
};

export default nextConfig;
