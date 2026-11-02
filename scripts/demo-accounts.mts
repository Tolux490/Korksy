/**
 * Konta demo z osobnymi hasłami (żadne hasło nie jest wypisywane):
 *  - SEED_USER_PASSWORD  → konta testowe @korkuj.test (rodzice, uczniowie, korepetytorzy),
 *  - ADMIN_PASSWORD      → admin@korkuj.test,
 *  - DEMO_PASSWORD       → konta pokazowe rodzic@ i korepetytor@korkuj.test (zakładane, jeśli ich nie ma).
 * Brakujące hasła generuje i dopisuje do .env.local. Nie usuwa danych.
 *
 *   npx tsx scripts/demo-accounts.mts            (ustawia hasła, zakłada konta pokazowe)
 *   npx tsx scripts/demo-accounts.mts --rotate   (losuje NOWE hasła dla wszystkich trzech grup)
 */
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types";

const ENV = ".env.local";
config({ path: ENV, quiet: true });
const rotate = process.argv.includes("--rotate");
const DOMAIN = "korkuj.test";

/** Hasło z .env.local albo nowe losowe (dopisane do pliku). */
function secret(name: string): string {
  const current = process.env[name];
  if (current && current.length >= 12 && !rotate) return current;
  const value = randomBytes(15).toString("base64url");
  let env = readFileSync(ENV, "utf8");
  env = new RegExp(`^${name}=.*$`, "m").test(env) ? env.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`) : `${env.trimEnd()}\n${name}=${value}\n`;
  writeFileSync(ENV, env);
  console.log(`${name}: ${current && !rotate ? "za krótkie, wygenerowano nowe" : rotate ? "wygenerowano nowe" : "wygenerowano"} (zapisane w ${ENV})`);
  return value;
}

const testers = secret("SEED_USER_PASSWORD");
const adminPassword = secret("ADMIN_PASSWORD");
const demo = secret("DEMO_PASSWORD");

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

const users: { id: string; email: string }[] = [];
for (let page = 1; page <= 10; page++) {
  const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  users.push(...(data?.users ?? []).map((u) => ({ id: u.id, email: u.email ?? "" })));
  if ((data?.users.length ?? 0) < 1000) break;
}
const byEmail = new Map(users.map((u) => [u.email, u.id]));

async function setPassword(id: string, password: string) {
  const { error } = await db.auth.admin.updateUserById(id, { password });
  if (error) throw new Error(error.message);
}

// --- hasła istniejących kont ----------------------------------------------------------
let testersUpdated = 0;
for (const u of users.filter((x) => x.email.endsWith(`@${DOMAIN}`))) {
  const isAdmin = u.email === `admin@${DOMAIN}`;
  const isDemo = u.email === `rodzic@${DOMAIN}` || u.email === `korepetytor@${DOMAIN}`;
  await setPassword(u.id, isAdmin ? adminPassword : isDemo ? demo : testers);
  if (!isAdmin && !isDemo) testersUpdated++;
}
console.log(`Hasła: ${testersUpdated} kont testowych, admin, konta pokazowe — ustawione.`);

// --- konta pokazowe ----------------------------------------------------------------------
async function createUser(email: string, fullName: string, role: "parent" | "tutor") {
  const existing = byEmail.get(email);
  if (existing) return { id: existing, created: false };
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: demo,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });
  if (error || !data.user) throw new Error(`${email}: ${error?.message}`);
  return { id: data.user.id, created: true };
}

const parent = await createUser(`rodzic@${DOMAIN}`, "Agnieszka Wójcik", "parent");
if (parent.created) {
  await db.from("students").insert({ parent_id: parent.id, first_name: "Zosia", level: "liceum", goals: "Matura z matematyki" });
}

const tutor = await createUser(`korepetytor@${DOMAIN}`, "Ewa Majewska", "tutor");
if (tutor.created) {
  // profil skopiowany z korepetytor1 (bio, przedmioty, ceny, grafik), żeby od razu było co oglądać
  const sourceId = byEmail.get(`korepetytor1@${DOMAIN}`);
  if (!sourceId) throw new Error("Brak korepetytor1 — uruchom najpierw npm run db:seed");
  const { data: src } = await db.from("tutors").select("*").eq("id", sourceId).single();
  await db
    .from("tutors")
    .update({
      bio: src!.bio?.replace(/jestem [^.]+\./, "jestem Ewa.") ?? null, education: src!.education, experience: src!.experience, city: src!.city, district: src!.district,
      lat: src!.lat, lng: src!.lng, travel_radius_km: src!.travel_radius_km, address: src!.address,
      cancellation_window_h: src!.cancellation_window_h, trial_price_pct: src!.trial_price_pct,
      status: "active", terms_accepted_at: new Date().toISOString(),
    })
    .eq("id", tutor.id);
  const { data: offerings } = await db.from("tutor_offerings").select("*").eq("tutor_id", sourceId);
  await db.from("tutor_offerings").insert(
    // bez id i znaczników czasu: nowe wiersze dostają własne
    (offerings ?? []).map((o) => ({ ...o, id: undefined, created_at: undefined, updated_at: undefined, tutor_id: tutor.id })),
  );
  const { data: rules } = await db.from("availability_rules").select("weekday, start_time, end_time").eq("tutor_id", sourceId);
  await db.from("availability_rules").insert((rules ?? []).map((r) => ({ ...r, tutor_id: tutor.id })));
}
console.log(
  `Konta pokazowe: rodzic@${DOMAIN} (${parent.created ? "założone" : "już było"}), korepetytor@${DOMAIN} (${tutor.created ? "założone" : "już było"}).`,
);
console.log(`Hasła są w ${ENV}: SEED_USER_PASSWORD (testerzy), ADMIN_PASSWORD (admin), DEMO_PASSWORD (konta pokazowe).`);
