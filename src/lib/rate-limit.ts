import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Limity prób (ochrona przed zgadywaniem haseł, spamem i zalewaniem rezerwacji).
 * Licznik w bazie (public.hit_rate_limit), więc działa między instancjami serwera.
 */
export const RATE_LIMITS = {
  loginIp: { limit: 30, windowSeconds: 900 },
  loginEmail: { limit: 8, windowSeconds: 900 },
  magicLinkEmail: { limit: 3, windowSeconds: 900 },
  magicLinkIp: { limit: 10, windowSeconds: 900 },
  signupIp: { limit: 5, windowSeconds: 3600 },
  message: { limit: 30, windowSeconds: 60 },
  messageDaily: { limit: 400, windowSeconds: 86_400 },
  attachment: { limit: 30, windowSeconds: 3600 },
  booking: { limit: 10, windowSeconds: 600 },
  report: { limit: 20, windowSeconds: 3600 },
  dataExport: { limit: 5, windowSeconds: 3600 },
  accountDeletion: { limit: 5, windowSeconds: 3600 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

export const TOO_MANY = "Za dużo prób. Odczekaj chwilę i spróbuj ponownie.";

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** true = można działać dalej. Gdy licznik nie odpowiada, przepuszczamy (awaria nie blokuje logowania). */
export async function allow(name: RateLimitName, subject: string): Promise<boolean> {
  const { limit, windowSeconds } = RATE_LIMITS[name];
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
    p_key: `${name}:${subject}`.slice(0, 200),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit", name, error.message);
    return true;
  }
  return data;
}

/** Kilka limitów naraz (np. IP i e-mail); wszystkie liczniki rosną. */
export async function allowAll(checks: [RateLimitName, string][]): Promise<boolean> {
  const results = await Promise.all(checks.map(([name, subject]) => allow(name, subject)));
  return results.every(Boolean);
}
