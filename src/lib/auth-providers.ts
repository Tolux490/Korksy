import "server-only";
import { publicEnv } from "@/lib/env";

/**
 * Które logowania zewnętrzne są włączone w Supabase (Authentication → Providers).
 * Przycisk Google / Apple pokazujemy dopiero, gdy dostawca działa, zamiast prowadzić do błędu.
 */
export async function enabledAuthProviders(): Promise<{ google: boolean; apple: boolean }> {
  const env = publicEnv();
  try {
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      next: { revalidate: 300 },
    });
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return { google: !!settings.external?.google, apple: !!settings.external?.apple };
  } catch {
    return { google: false, apple: false };
  }
}
