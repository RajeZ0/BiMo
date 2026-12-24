import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["unpdf", "pdf-lib", "mammoth", "@prisma/client"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
