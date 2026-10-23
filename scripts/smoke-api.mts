/**
 * Test API aplikacji mobilnej (/api/v1) na produkcji: logowanie kontami testowymi przez jednorazowy link,
 * odczyt lekcji, rozmów, wyszukiwarki, profilu, terminów; sprawdzenie uprawnień. Niczego nie rezerwuje ani nie odwołuje.
 *
 *   npx tsx scripts/smoke-api.mts [https://korki-six.vercel.app]
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
const app = process.argv[2] ?? "https://korki-six.vercel.app";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
};
async function token(email: string) {
  const { data } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const { data: s } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: data.properties!.hashed_token });
  return s.session!.access_token;
}
async function call(t: string, path: string, init?: RequestInit) {
  const res = await fetch(`${app}${path}`, { ...init, headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...init?.headers } });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const tutor = await token("korepetytor1@korkuj.test");
const parent = await token("rodzic1@korkuj.test");

const past = await call(tutor, "/api/v1/lessons?view=past");
check("korepetytor: przeszłe lekcje", past.status === 200 && Array.isArray(past.body), `${past.body?.length} lekcji`);
const lessonId = past.body?.[0]?.id;
if (lessonId) {
  const detail = await call(tutor, `/api/v1/lessons/${lessonId}`);
  check("korepetytor: szczegóły lekcji", detail.status === 200 && detail.body.viewer === "tutor", `${detail.body?.subject}, ${detail.body?.statusLabel}, notatka: ${!!detail.body?.note}`);
  const stranger = await call(parent, `/api/v1/lessons/${lessonId}`);
  check("cudza lekcja niewidoczna", stranger.status === 404 || stranger.body?.viewer === "payer", `HTTP ${stranger.status}`);
  const badOutcome = await call(parent, `/api/v1/lessons/${lessonId}/outcome`, { method: "POST", body: JSON.stringify({ outcome: "attended" }) });
  check("rodzic nie oznacza lekcji", badOutcome.status === 403);

  // zapis notatki i odczyt; potem przywracamy stan sprzed testu
  const { data: before } = await admin.from("lesson_notes").select("*").eq("lesson_id", lessonId).maybeSingle();
  const saved = await call(tutor, `/api/v1/lessons/${lessonId}/note`, {
    method: "PUT",
    body: JSON.stringify({ topic: "Test API", homework: "Zadanie testowe", progress: 4, privateNote: "notatka testowa" }),
  });
  const after = await call(tutor, `/api/v1/lessons/${lessonId}`);
  check("notatka zapisana", saved.status === 200 && after.body?.note?.topic === "Test API" && after.body?.privateNote === "notatka testowa", `${saved.status} ${JSON.stringify(saved.body)} ${after.body?.note?.topic}`);
  const parentView = await call(parent, `/api/v1/lessons/${lessonId}`);
  check("prywatna notatka niewidoczna dla innych", parentView.status === 404 || parentView.body?.privateNote === null);
  if (before) await admin.from("lesson_notes").upsert(before);
  else await admin.from("lesson_notes").delete().eq("lesson_id", lessonId);
  await admin.from("lesson_private_notes").delete().eq("lesson_id", lessonId);
}
const me = await call(tutor, "/api/v1/me");
check("/me", me.status === 200 && me.body?.role === "tutor" && me.body?.signupIncomplete === false);

const convs = await call(tutor, "/api/v1/conversations");
check("rozmowy korepetytora", convs.status === 200 && Array.isArray(convs.body), `${convs.body?.length} rozmów`);
if (convs.body?.[0]) {
  const conv = await call(tutor, `/api/v1/conversations/${convs.body[0].id}`);
  check("wątek rozmowy", conv.status === 200 && Array.isArray(conv.body?.messages), `${conv.body?.partnerName}, ${conv.body?.messages?.length} wiadomości`);
}

const search = await call(parent, "/api/v1/tutors?przedmiot=matematyka");
check("wyszukiwarka", search.status === 200 && search.body?.tutors?.length > 0, `${search.body?.total} wyników, ${search.body?.subjects?.length} przedmiotów`);
const slug = search.body?.tutors?.[0]?.slug;
if (slug) {
  const profile = await call(parent, `/api/v1/tutors/${slug}`);
  check("profil korepetytora", profile.status === 200 && profile.body?.offerings?.length > 0, `${profile.body?.name}, ${profile.body?.offerings?.length} ofert`);
  const slots = await call(parent, `/api/v1/tutors/${slug}/slots?duration=60`);
  check("wolne terminy", slots.status === 200 && Array.isArray(slots.body), `${slots.body?.length} dni z terminami`);
}
const kids = await call(parent, "/api/v1/students");
check("dzieci rodzica", kids.status === 200 && kids.body?.length > 0, kids.body?.map((k: { firstName: string }) => k.firstName).join(", "));
const tutorBooking = await call(tutor, "/api/v1/bookings", { method: "POST", body: "{}" });
check("korepetytor nie rezerwuje", tutorBooking.status === 403);
const badToken = await call(parent, "/api/v1/push-tokens", { method: "POST", body: JSON.stringify({ token: "abc", platform: "ios" }) });
check("zły token push odrzucony", badToken.status === 400);

// odczyty dodane razem z kontem, grafikiem, zarobkami, uczniami i płatnościami w aplikacji
const reads: [string, string, (b: Record<string, unknown>) => boolean][] = [
  [tutor, "/api/v1/me/profile", (b) => typeof b.fullName === "string"],
  [tutor, "/api/v1/me/calendar", (b) => typeof b.url === "string"],
  [tutor, "/api/v1/me/deletion", (b) => Array.isArray(b.blockers)],
  [tutor, "/api/v1/tutor/profile", (b) => Array.isArray(b.offerings) && Array.isArray(b.subjects)],
  [tutor, "/api/v1/tutor/schedule", (b) => Array.isArray(b.rules)],
  [tutor, "/api/v1/tutor/week/2026-10-02", (b) => Array.isArray(b.days) && (b.days as unknown[]).length === 7],
  [tutor, "/api/v1/tutor/earnings", (b) => typeof b.paidOut === "number"],
  [tutor, "/api/v1/tutor/students", (b) => Array.isArray(b.students)],
  [tutor, "/api/v1/tutor/verification", (b) => typeof b.status === "string"],
  [parent, "/api/v1/payments", (b) => typeof b.balance === "number"],
  [parent, "/api/v1/students", (b) => Array.isArray(b)],
  [parent, "/api/v1/tutors", (b) => Array.isArray(b.cities) && Array.isArray(b.levels)],
];
for (const [t, path, ok] of reads) {
  const r = await call(t, path);
  check(path, r.status === 200 && ok(r.body), `HTTP ${r.status}`);
}
const forbidden = await call(parent, "/api/v1/tutor/earnings");
check("rodzic nie widzi zarobków korepetytora", forbidden.status === 403);

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
