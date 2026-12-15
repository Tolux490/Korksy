// Wstawia portrety z folderu zdjecia/ (nazwa pliku = slug, np. ewa-m.jpg) testowym korepetytorom.
//
//   node scripts/set-photos.mjs          → wgrywa zdjęcia i ustawia je w profilach
//   node scripts/set-photos.mjs --usun   → usuwa zdjęcia z tych profili (powrót do inicjałów)
//
// Tylko konta @korkuj.test. Zdjęcie: kwadrat 800 × 800 JPEG do Supabase Storage (tutor-photos/<id>/…),
// tak samo jak przy wgrywaniu ze strony.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const KORKI = "C:/Users/antol/Desktop/korki";
const req = createRequire(`${KORKI}/package.json`);
const { createClient } = req("@supabase/supabase-js");
const sharp = req("sharp");

const env = Object.fromEntries(
  readFileSync(`${KORKI}/.env.local`, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const remove = process.argv.includes("--usun");
const DIR = path.resolve("zdjecia");

const files = readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
if (!files.length) throw new Error(`Brak zdjęć w ${DIR}`);

for (const file of files) {
  const slug = path.parse(file).name.toLowerCase();
  const { data: tutor } = await db.from("tutors").select("id, slug").eq("slug", slug).maybeSingle();
  if (!tutor) {
    console.log(`${file}: nie ma korepetytora o adresie ${slug}, pomijam`);
    continue;
  }
  const { data: user } = await db.auth.admin.getUserById(tutor.id);
  if (!user?.user?.email?.endsWith("@korkuj.test")) {
    console.log(`${slug}: to nie jest konto testowe, pomijam`);
    continue;
  }

  const { data: old } = await db.storage.from("tutor-photos").list(tutor.id);
  const oldPaths = (old ?? []).map((f) => `${tutor.id}/${f.name}`);

  if (remove) {
    await db.from("tutors").update({ photo_url: null }).eq("id", tutor.id);
    if (oldPaths.length) await db.storage.from("tutor-photos").remove(oldPaths);
    console.log(`${slug}: zdjęcie usunięte`);
    continue;
  }

  const jpg = await sharp(path.join(DIR, file)).rotate().resize(800, 800, { fit: "cover", position: "attention" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  const key = `${tutor.id}/${Date.now()}.jpg`;
  const { error: upErr } = await db.storage.from("tutor-photos").upload(key, jpg, { contentType: "image/jpeg" });
  if (upErr) throw new Error(`${slug}: ${upErr.message}`);
  const url = db.storage.from("tutor-photos").getPublicUrl(key).data.publicUrl;
  const { error } = await db.from("tutors").update({ photo_url: url }).eq("id", tutor.id);
  if (error) throw new Error(`${slug}: ${error.message}`);
  if (oldPaths.length) await db.storage.from("tutor-photos").remove(oldPaths);
  console.log(`${slug}: zdjęcie ustawione (${Math.round(jpg.length / 1024)} KB)`);
}
