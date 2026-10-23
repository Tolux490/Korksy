import "server-only";
import { z } from "zod";
import { parseOrExplain } from "./env";

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

let cached: z.infer<typeof serverSchema> | undefined;

/** Sekrety tylko dla serwera. Import z komponentu klienckiego przerwie build (server-only). */
export function serverEnv() {
  cached ??= parseOrExplain(serverSchema, {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  return cached;
}
