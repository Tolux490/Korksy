import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // W katalogu domowym leży osierocony package-lock.json — bez tego Turbopack
  // mógłby uznać C:\Users\<user> za korzeń workspace'u.
  turbopack: { root: path.resolve(__dirname) },
  // API aplikacji mobilnej: uwierzytelnienie tokenem w nagłówku (bez ciasteczek), więc dowolne źródło
  // jest bezpieczne; potrzebne dla podglądu aplikacji w przeglądarce (aplikacje natywne CORS nie sprawdzają).
  async headers() {
    return [
      {
        source: "/api/v1/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, PATCH, DELETE, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Authorization, Content-Type" },
          { key: "Access-Control-Max-Age", value: "86400" },
        ],
      },
    ];
  },
};

export default nextConfig;
