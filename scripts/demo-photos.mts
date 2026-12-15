/**
 * Zdjęcia profilowe testowych korepetytorów (konta @korkuj.test).
 *
 * Zdjęcia leżą w scripts/demo-photos/ (darmowe, licencja Unsplash), a lista
 * „kto ma które zdjęcie” i autorzy w scripts/demo-photos/zdjecia.json.
 * Skrypt wgrywa każde zdjęcie do Storage (tutor-photos/<id>/demo.jpg) i zapisuje
 * adres w tutors.photo_url. Można go puszczać wiele razy.
 *
 *   npx tsx scripts/demo-photos.mts            (wgraj i ustaw)
 *   npx tsx scripts/demo-photos.mts --usun     (usuń zdjęcia testowych korepetytorów)
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });
const DIR = "scripts/demo-photos";
const DOMAIN = "korkuj.test";
const remove = process.argv.includes("--usun");

type Entry = { email: string; file: string; author: string; source: string };
const entries: Entry[] = JSON.parse(readFileSync(`${DIR}/zdjecia.json`, "utf8"));
if (entries.some((e) => !e.email.endsWith(`@${DOMAIN}`))) throw new Error(`Tylko konta @${DOMAIN}.`);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Brak NEXT_PUBLIC_SUPABASE_URL albo SUPABASE_SERVICE_ROLE_KEY w .env.local.");
const db = createClient<Database>(url, key, { auth: { persistSession: false } });

const ids = new Map<string, string>();
for (let page = 1; page <= 10; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(error.message);
  for (const u of data.users) if (u.email) ids.set(u.email, u.id);
  if (data.users.length < 1000) break;
}

let done = 0;
for (const e of entries) {
  const id = ids.get(e.email);
  if (!id) {
    console.warn(`${e.email}: nie ma takiego konta, pomijam`);
    continue;
  }
  const path = `${id}/demo.jpg`;
  if (remove) {
    await db.storage.from("tutor-photos").remove([path]);
    const { error } = await db.from("tutors").update({ photo_url: null }).eq("id", id);
    if (error) throw new Error(`${e.email}: ${error.message}`);
  } else {
    const { error: upErr } = await db.storage
      .from("tutor-photos")
      .upload(path, readFileSync(`${DIR}/${e.file}`), { contentType: "image/jpeg", upsert: true });
    if (upErr) throw new Error(`${e.email}: ${upErr.message}`);
    // ?v= omija pamięć podręczną przeglądarki po podmianie zdjęcia
    const publicUrl = `${db.storage.from("tutor-photos").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error } = await db.from("tutors").update({ photo_url: publicUrl }).eq("id", id);
    if (error) throw new Error(`${e.email}: ${error.message}`);
  }
  done++;
}
console.log(`${remove ? "Usunięto" : "Ustawiono"} zdjęcia: ${done} z ${entries.length}.`);
