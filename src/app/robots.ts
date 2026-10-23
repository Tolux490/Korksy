import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const base = publicEnv().NEXT_PUBLIC_APP_URL;
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/panel", "/tutor", "/admin", "/onboarding", "/wiadomosci", "/rezerwacja", "/auth", "/api", "/z/"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
