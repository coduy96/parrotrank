import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" } : {}),
  transpilePackages: ["@parrotrank/core"],
};

export default nextConfig;
