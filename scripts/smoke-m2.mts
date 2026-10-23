/**
 * Test dymny M2 na prawdziwym Supabase: przechodzi kreator korepetytora tymi
 * samymi zapytaniami co aplikacja (z uprawnieniami korepetytora, przez RLS),
 * publikuje profil i sprawdza, że rodzic go znajduje.
 *
 *   npx tsx scripts/smoke-m2.mts
 *
 * Tworzy tymczasowe konto smoke-*@korkuj.test i na końcu je usuwa.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types.ts";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures += 1;
}

const email = `smoke-${Date.now()}@korkuj.test`;
const password = `Smoke-${crypto.randomUUID()}`;
const { data: created, error: createError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: "Smoke Testowy", role: "tutor" },
});
if (createError || !created.user) throw createError;
const id = created.user.id;

try {
  const tutor = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  await tutor.auth.signInWithPassword({ email, password });

  // krok 1
  const s1 = await tutor.from("tutors").update({ city: "Warszawa", district: "Wilanów", lat: 52.165, lng: 21.088 }).eq("id", id);
  check("krok 1: miasto i dzielnica", !s1.error, s1.error);

  // zdjęcie: tylko do własnego folderu
  const png = new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });
  const own = await tutor.storage.from("tutor-photos").upload(`${id}/smoke.png`, png, { contentType: "image/png" });
  check("zdjęcie: upload do własnego folderu", !own.error, own.error);
  const foreign = await tutor.storage.from("tutor-photos").upload(`00000000-0000-0000-0000-000000000000/x.png`, png, { contentType: "image/png" });
  check("zdjęcie: odmowa zapisu do cudzego folderu", !!foreign.error);
  const photoUrl = tutor.storage.from("tutor-photos").getPublicUrl(`${id}/smoke.png`).data.publicUrl;
  const p = await tutor.from("tutors").update({ photo_url: photoUrl }).eq("id", id);
  check("zdjęcie: zapis adresu", !p.error, p.error);
  const badPhoto = await tutor.from("tutors").update({ photo_url: "https://evil.example/x.png" }).eq("id", id);
  check("zdjęcie: odmowa obcego adresu", badPhoto.error?.code === "23514", badPhoto.error);

  // krok 2
  const { data: subject } = await tutor.from("subjects").select("id").eq("slug", "chemia").single();
  const s2 = await tutor.from("tutor_offerings").insert({
    tutor_id: id,
    subject_id: subject!.id,
    levels: ["liceum", "matura_rozsz"],
    modes: ["online"],
    price_60: 9900,
  });
  check("krok 2: przedmiot z ceną", !s2.error, s2.error);

  // krok 3: baza odrzuca dane kontaktowe
  const phoneBio = await tutor.from("tutors").update({ bio: "Zadzwoń 600 700 800 ".repeat(10) }).eq("id", id);
  check("krok 3: odmowa bio z telefonem (constraint w bazie)", phoneBio.error?.code === "23514", phoneBio.error);
  const s3 = await tutor
    .from("tutors")
    .update({ bio: "Uczę chemii w liceum i przygotowuję do matury rozszerzonej. ".repeat(4) })
    .eq("id", id);
  check("krok 3: poprawne bio", !s3.error, s3.error);

  // krok 4
  const s4 = await tutor.from("availability_rules").insert({ tutor_id: id, weekday: 3, start_time: "17:00", end_time: "20:00" });
  check("krok 4: przedział dostępności", !s4.error, s4.error);

  // krok 5: korepetytor nie może sam zmienić statusu…
  const selfPublish = await tutor.from("tutors").update({ status: "active" }).eq("id", id);
  check("krok 5: odmowa samodzielnej zmiany statusu", !!selfPublish.error);
  // …robi to serwer po sprawdzeniu kompletności (publishProfile)
  const publish = await admin.from("tutors").update({ status: "active", terms_accepted_at: new Date().toISOString() }).eq("id", id);
  check("krok 5: publikacja przez serwer", !publish.error, publish.error);

  // rodzic (anonim) znajduje go po przedmiocie, mieście i cenie — kryterium ukończenia M2
  const guest = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const { data: found, error: searchError } = await guest.rpc("search_tutors", {
    p_subject: "chemia",
    p_city: "warszawa",
    p_price_max: 10000,
  });
  check("wyszukiwarka: chemia + Warszawa + do 100 zł znajduje nowy profil", !!found?.some((t) => t.id === id), searchError);
  const { data: tooCheap } = await guest.rpc("search_tutors", { p_subject: "chemia", p_city: "warszawa", p_price_max: 9000 });
  check("wyszukiwarka: limit 90 zł go wyklucza", !tooCheap?.some((t) => t.id === id));

  const { data: profile } = await guest.from("public_tutors").select("slug, display_name, photo_url").eq("id", id).single();
  check("profil publiczny: widoczny jako „Smoke T.”", profile?.display_name === "Smoke T.", profile);
  console.log(`  profil: /korepetytor/${profile?.slug}`);
} finally {
  await admin.storage.from("tutor-photos").remove([`${id}/smoke.png`]);
  await admin.auth.admin.deleteUser(id);
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
