import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

/**
 * Klient z kluczem service role: omija RLS. Tylko w kodzie serwerowym, tylko
 * tam, gdzie SPEC.md wymaga zapisu przez serwer (statusy lekcji, kwoty,
 * płatności, webhooki). Nigdy nie przekazuj go ani jego wyników bez filtrowania
 * do klienta.
 */
export function createAdminClient() {
  return createClient<Database>(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
