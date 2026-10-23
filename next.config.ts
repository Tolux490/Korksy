import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // W katalogu domowym leży osierocony package-lock.json — bez tego Turbopack
  // mógłby uznać C:\Users\<user> za korzeń workspace'u.
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
