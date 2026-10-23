import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";

/**
 * Klient bez sesji (rola anon) do danych publicznych tam, gdzie nie ma żądania
 * z ciasteczkami — np. sitemap.xml. Widzi dokładnie to, co niezalogowany gość.
 */
export function createPublicClient() {
  const env = publicEnv();
  return createSupabaseClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
