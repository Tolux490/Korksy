/**
 * Harmonogram zadań aplikacji po wdrożeniu (M8): pg_cron w Supabase co kilka minut woła
 * /api/cron/* na produkcyjnym adresie z nagłówkiem Authorization: Bearer CRON_SECRET.
 * Adres i sekret trafiają do Supabase Vault (zaszyfrowane), nie do treści zadań.
 *
 *   npx tsx scripts/schedule-cron.mts https://twoja-aplikacja.vercel.app
 *
 * CRON_SECRET bierzemy z .env.local — musi być ten sam, co w zmiennych środowiskowych Vercela.
 * Ponowne uruchomienie (np. zmiana adresu) nadpisuje zadania i sekrety.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });

const appUrl = process.argv[2];
if (!appUrl || !/^https:\/\/[^/]+/.test(appUrl)) {
  console.error("Podaj adres aplikacji (https://…), np.: npx tsx scripts/schedule-cron.mts https://korki.vercel.app");
  process.exit(1);
}
const secret = process.env.CRON_SECRET;
if (!secret || secret.length < 16) {
  console.error("Ustaw CRON_SECRET (min. 16 znaków) w .env.local i w Vercelu — ten sam w obu miejscach.");
  process.exit(1);
}

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

// sprawdzenie przed zapisem: endpoint odpowiada i akceptuje sekret
const probe = await fetch(`${appUrl.replace(/\/$/, "")}/api/cron/expire-holds`, {
  method: "POST",
  headers: { Authorization: `Bearer ${secret}` },
}).catch((e: unknown) => e as Error);
if (probe instanceof Error || !probe.ok) {
  const why = probe instanceof Error ? probe.message : `HTTP ${probe.status}`;
  console.error(`Endpoint ${appUrl}/api/cron/expire-holds nie działa (${why}). Sprawdź adres i CRON_SECRET w Vercelu.`);
  process.exit(1);
}

const { data, error } = await db.rpc("configure_app_cron", { p_app_url: appUrl, p_secret: secret });
if (error) {
  console.error(`configure_app_cron: ${error.message}`);
  process.exit(1);
}
console.log(`✓ Zaplanowano: ${(data ?? []).join(", ")}`);

const { data: jobs } = await db.rpc("app_cron_status");
for (const j of jobs ?? []) console.log(`  ${j.jobname.padEnd(32)} ${j.schedule}`);
