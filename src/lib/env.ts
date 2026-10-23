import { z } from "zod";

/**
 * Zmienne publiczne (trafiają do przeglądarki). Next.js wstawia NEXT_PUBLIC_*
 * w czasie budowania tylko przy dosłownym odwołaniu process.env.NAZWA, stąd
 * jawne wypisanie każdej z nich.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
});

export type PublicEnv = z.infer<typeof publicSchema>;

let cachedPublic: PublicEnv | undefined;

export function publicEnv(): PublicEnv {
  cachedPublic ??= parseOrExplain(publicSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  });
  return cachedPublic;
}

function parseOrExplain<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const missing = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Brak lub błędne zmienne środowiskowe: ${missing}. Skopiuj .env.example do .env.local.`);
  }
  return result.data;
}

export { parseOrExplain };
