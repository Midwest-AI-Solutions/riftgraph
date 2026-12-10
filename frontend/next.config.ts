import type { NextConfig } from "next";

const isStaticExport = process.env.NEXT_PUBLIC_DEMO_MODE === "static";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" } : {}),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
