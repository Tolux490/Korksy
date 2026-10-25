/**
 * Historia dla kont inwestora (pokaz aplikacji): przeszłe i nadchodzące lekcje, notatki po lekcjach,
 * propozycja stałego terminu i rozmowy (z korepetytorami, u których były lekcje, i z takimi, u których jeszcze nie).
 *
 *   npx tsx scripts/demo-activity.mts          (najpierw: npx tsx scripts/demo-accounts.mts)
 *   npx tsx scripts/demo-activity.mts --force  (dokłada drugi raz, gdy konto ma już lekcje)
 *
 * Lekcje powstają tą samą drogą co prawdziwe: create_booking_hold → confirm_booking_payment (płatność „demo”,
 * bez Stripe), a przeszłe: przesunięcie w przeszłość → mark_lesson_outcome → record_payout (wypłata „demo”).
 * Powiadomienia wygenerowane przy zakładaniu są usuwane, żeby nie szły e-maile i push o starych lekcjach.
 * Tylko konta @korkuj.test.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types";
import { addDays, mondayOf, toWarsaw, warsawToUtc } from "../src/lib/warsaw-time";

config({ path: ".env.local", quiet: true });
const force = process.argv.includes("--force");
const DOMAIN = "korkuj.test";
const started = new Date();

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

async function must<T>(label: string, promise: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await promise;
  // zapisy bez .select() oddają null; tam, gdzie wynik jest potrzebny, zapytanie zawsze go zwraca
  if (error) throw new Error(`${label}: ${error.message}`);
  return data as NonNullable<T>;
}

// --- konta ----------------------------------------------------------------------------
const users: { id: string; email: string }[] = [];
for (let page = 1; page <= 10; page++) {
  const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  users.push(...(data?.users ?? []).map((u) => ({ id: u.id, email: u.email ?? "" })));
  if ((data?.users.length ?? 0) < 1000) break;
}
const idOf = (local: string) => {
  const id = users.find((u) => u.email === `${local}@${DOMAIN}`)?.id;
  if (!id) throw new Error(`Brak konta ${local}@${DOMAIN} (npm run db:seed, potem scripts/demo-accounts.mts)`);
  return id;
};

const investorParent = idOf("inwestor-rodzic");
const investorTutor = idOf("inwestor-korepetytor");
const katarzyna = idOf("korepetytor3"); // angielski
const krzysztof = idOf("korepetytor12"); // chemia
const natalia = idOf("korepetytor9"); // biologia
const rodzic2 = idOf("rodzic2");
const rodzic3 = idOf("rodzic3");
const rodzic4 = idOf("rodzic4");
const rodzic5 = idOf("rodzic5");

const existing = await must("lekcje", db.from("lessons").select("id").eq("tutor_id", investorTutor).limit(1));
if (existing.length && !force) {
  console.log("Konto inwestora ma już lekcje — nic nie robię (--force, żeby dołożyć jeszcze raz).");
  process.exit(0);
}

// grafik korepetytora inwestora: pon–czw 15–20, sobota 9–13 (lekcje demo mieszczą się w godzinach pracy)
await must("grafik usuń", db.from("availability_rules").delete().eq("tutor_id", investorTutor));
await must(
  "grafik",
  db.from("availability_rules").insert([
    ...[1, 2, 3, 4].map((weekday) => ({ tutor_id: investorTutor, weekday, start_time: "15:00", end_time: "20:00" })),
    { tutor_id: investorTutor, weekday: 6, start_time: "09:00", end_time: "13:00" },
  ]),
);

// --- dzieci -----------------------------------------------------------------------------
async function child(parentId: string, firstName: string, level: Database["public"]["Tables"]["students"]["Insert"]["level"], goals?: string) {
  const found = await must("uczeń", db.from("students").select("id").eq("parent_id", parentId).eq("first_name", firstName).limit(1));
  if (found[0]) return found[0].id;
  const row = await must("nowy uczeń", db.from("students").insert({ parent_id: parentId, first_name: firstName, level, goals }).select("id").single());
  return row.id;
}
const zosia = await child(investorParent, "Zosia", "liceum", "Matura z matematyki");
const kuba = await child(investorParent, "Kuba", "kl_4_8", "Egzamin ósmoklasisty z angielskiego");
const filip = await child(rodzic3, "Filip", "matura_rozsz");
const antek = await child(rodzic5, "Antek", "matura_podst");

async function offering(tutorId: string, subject: string) {
  const rows = await must("oferta", db.from("tutor_offerings").select("id, modes, price_45, price_60, price_90, subjects!inner(slug)").eq("tutor_id", tutorId).eq("subjects.slug", subject));
  if (!rows[0]) throw new Error(`Brak oferty ${subject}`);
  return rows[0];
}

// --- lekcje -----------------------------------------------------------------------------
let farSlot = 0;
const thisMonday = mondayOf(toWarsaw(new Date()).date);

/**
 * Lekcje co tydzień: dzień tygodnia (1 = pon), godzina, tygodnie względem bieżącego (−3 = trzy tygodnie temu).
 * Przeszłe kończą się jako odbyte i wypłacone, przyszłe jako opłacone.
 */
async function lessons(opts: {
  payer: string;
  student: string;
  tutor: string;
  subject: string;
  mode: "online" | "at_tutor" | "at_student";
  weekday: number;
  hour: number;
  weeks: number[];
  notes?: { topic: string; went_well: string; homework: string; progress: number }[];
}) {
  const o = await offering(opts.tutor, opts.subject);
  const price = o.price_60 ?? Math.round(((o.price_45 ?? o.price_90 ?? 6000) * 60) / 45);
  const tutorRow = await must("korepetytor", db.from("tutors").select("plan, intro_started_at").eq("id", opts.tutor).single());
  const fee = await must(
    "prowizja",
    db.rpc("compute_platform_fee", { p_price: price, p_plan: tutorRow.plan, p_source: "marketplace", p_intro_started_at: tutorRow.intro_started_at! }),
  );
  const ids: { id: string; past: boolean }[] = [];

  for (const [i, week] of opts.weeks.entries()) {
    const date = addDays(thisMonday, week * 7 + opts.weekday - 1);
    const start = warsawToUtc(date, opts.hour * 60)!;
    const past = start.getTime() < Date.now();
    // przeszłą lekcję zakładamy daleko w przyszłości (blokada wymaga przyszłego startu), potem ją przesuwamy
    const holdStart = past ? new Date(Date.now() + (120 + farSlot++ * 3) * 3_600_000) : start;
    holdStart.setUTCMinutes(0, 0, 0);
    const [hold] = await must(
      `rezerwacja ${opts.subject} ${date}`,
      db.rpc("create_booking_hold", {
        p_payer_id: opts.payer,
        p_student_id: opts.student,
        p_offering_id: o.id,
        p_type: "single",
        p_starts_at: holdStart.toISOString(),
        p_duration_min: 60,
        p_mode: opts.mode,
        p_notes: "",
        p_address: opts.mode === "at_student" ? "ul. Puławska 120, Warszawa" : "",
        p_price: price,
        p_platform_fee: fee,
        p_tutor_net: price - fee,
        p_hold_minutes: 35,
      }),
    );
    const tag = `demo_${hold.booking_id.slice(0, 8)}`;
    await must(
      "płatność",
      db.rpc("confirm_booking_payment", {
        p_booking_id: hold.booking_id,
        p_session_id: `cs_${tag}`,
        p_payment_intent_id: `pi_${tag}`,
        p_charge_id: `ch_${tag}`,
        p_method: "blik",
        p_amount: price,
      }),
    );
    if (past) {
      const end = new Date(start.getTime() + 60 * 60_000);
      await must("przesunięcie", db.from("lessons").update({ starts_at: start.toISOString(), ends_at: end.toISOString() }).eq("id", hold.lesson_id));
      const paidAt = new Date(start.getTime() - 3 * 86_400_000).toISOString();
      await must("data płatności", db.from("payments").update({ created_at: paidAt }).eq("booking_id", hold.booking_id));
      await must("odbyła się", db.rpc("mark_lesson_outcome", { p_lesson_id: hold.lesson_id, p_actor_id: opts.tutor, p_outcome: "attended" }));
      await must("wypłata", db.rpc("record_payout", { p_lesson_id: hold.lesson_id, p_stripe_transfer_id: `tr_${tag}`, p_amount: price - fee }));
      const note = opts.notes?.[i];
      if (note) await must("notatka", db.from("lesson_notes").insert({ lesson_id: hold.lesson_id, ...note, to_improve: null }));
    }
    ids.push({ id: hold.lesson_id, past });
  }
  return ids;
}

const MATH_NOTES = [
  { topic: "Funkcja kwadratowa: postać kanoniczna", went_well: "Szybkie wyznaczanie wierzchołka.", homework: "Arkusz CKE 2024, zadania 5–9.", progress: 3 },
  { topic: "Nierówności kwadratowe", went_well: "Dobrze rysuje parabolę i czyta rozwiązania z wykresu.", homework: "Zbiór Kiełbasy, rozdział 4, zad. 12–20.", progress: 3 },
  { topic: "Ciągi arytmetyczne i geometryczne", went_well: "Wzory na sumę ma opanowane.", homework: "Powtórka: zadania otwarte z ciągów z 3 ostatnich matur.", progress: 4 },
  { topic: "Próbna matura: omówienie błędów", went_well: "68% z próbnej, wyraźny postęp od września.", homework: "Poprawić zadania 22–26, przynieść pytania.", progress: 4 },
];

await lessons({ payer: investorParent, student: zosia, tutor: investorTutor, subject: "matematyka", mode: "online", weekday: 2, hour: 16, weeks: [-3, -2, -1, 0, 1, 2], notes: MATH_NOTES });
await lessons({
  payer: investorParent, student: zosia, tutor: investorTutor, subject: "fizyka", mode: "at_tutor", weekday: 4, hour: 17, weeks: [0, 1],
  notes: [{ topic: "Kinematyka: ruch jednostajnie przyspieszony", went_well: "Dobrze czyta wykresy v(t).", homework: "5 zadań z ruchu po okręgu (karta w czacie).", progress: 3 }],
});
await lessons({
  payer: investorParent, student: kuba, tutor: katarzyna, subject: "angielski", mode: "online", weekday: 3, hour: 17, weeks: [-1, 0, 1],
  notes: [
    { topic: "Present Perfect vs Past Simple", went_well: "Bardzo dobra wymowa, chętnie mówi.", homework: "Ćwiczenia 3–6 ze strony 42 w podręczniku.", progress: 4 },
    { topic: "Egzamin ósmoklasisty: czytanie ze zrozumieniem", went_well: "8/10 w teście.", homework: "Arkusz próbny 2025, część 2.", progress: 4 },
  ],
});
await lessons({ payer: rodzic3, student: filip, tutor: investorTutor, subject: "matematyka", mode: "online", weekday: 1, hour: 17, weeks: [-2, -1, 0, 1, 2] });
await lessons({ payer: rodzic5, student: antek, tutor: investorTutor, subject: "fizyka", mode: "at_student", weekday: 3, hour: 16, weeks: [0, 1] });

// propozycja stałego terminu (rodzic zobaczy ją na ekranie głównym): fizyka w czwartki od za 3 tygodnie
const physics = await offering(investorTutor, "fizyka");
const { error: standingError } = await db.rpc("propose_standing_slot", {
  p_tutor_id: investorTutor,
  p_student_id: zosia,
  p_offering_id: physics.id,
  p_weekday: 4,
  p_start_time: "17:00",
  p_duration_min: 60,
  p_mode: "at_tutor",
  p_address: "",
  p_first_date: addDays(thisMonday, 3 * 7 + 3),
  p_note: "Jak rozmawialiśmy: stały czwartek, żeby do matury przerobić całą mechanikę.",
});
if (standingError) console.log(`Stały termin pominięty: ${standingError.message}`);

// --- rozmowy ------------------------------------------------------------------------------
type Line = [who: "tutor" | "parent", text: string, daysAgo: number];

async function conversation(tutor: string, parent: string, lines: Line[], opts: { unreadFor?: "tutor" | "parent" } = {}) {
  const conv = await must("rozmowa", db.rpc("get_or_create_conversation", { p_tutor_id: tutor, p_payer_id: parent }));
  for (const [i, [who, text, daysAgo]] of lines.entries()) {
    const id = await must("wiadomość", db.rpc("post_message", { p_conversation_id: conv, p_sender_id: who === "tutor" ? tutor : parent, p_body: text, p_masked: false }));
    // kolejne wiadomości tego samego dnia co kilka minut
    const at = new Date(Date.now() - daysAgo * 86_400_000 + i * 7 * 60_000);
    await must("data wiadomości", db.from("messages").update({ created_at: at.toISOString() }).eq("id", id));
  }
  const last = new Date(Date.now() - lines[lines.length - 1][2] * 86_400_000 + (lines.length - 1) * 7 * 60_000);
  const read = (side: "tutor" | "parent") => (opts.unreadFor === side ? new Date(last.getTime() - 60_000) : new Date()).toISOString();
  await must(
    "przeczytane",
    db.from("conversations").update({ last_message_at: last.toISOString(), tutor_last_read_at: read("tutor"), parent_last_read_at: read("parent") }).eq("id", conv),
  );
}

// rodzic inwestora ↔ korepetytor inwestora (są lekcje)
await conversation(investorTutor, investorParent, [
  ["parent", "Dzień dobry, szukam korepetycji z matematyki dla córki, liceum, matura w maju. Czy ma Pan wolne wtorki po szkole?", 30],
  ["tutor", "Dzień dobry! Tak, wtorki o 16:00 są wolne. Proponuję zacząć od krótkiej diagnozy, żeby zobaczyć, co trzeba powtórzyć.", 30],
  ["parent", "Super, rezerwuję pierwszy wtorek.", 30],
  ["tutor", "Po lekcji: Zosia dobrze radzi sobie z funkcjami, popracujemy nad ciągami i stereometrią. Zadanie domowe w notatce.", 21],
  ["parent", "Dziękuję! Czy da się dołożyć fizykę w czwartki? Też jest na maturze.", 6],
  ["tutor", "Oczywiście, czwartek 17:00 u mnie. Wysłałem też propozycję stałego terminu, żeby nikt nam nie zajął godziny.", 5],
  ["tutor", "Przypominam: we wtorek przerabiamy próbną maturę, proszę żeby Zosia wzięła kalkulator.", 1],
], { unreadFor: "parent" });

// rodzic inwestora ↔ angielski (są lekcje)
await conversation(katarzyna, investorParent, [
  ["parent", "Dzień dobry, Kuba jest w 8 klasie i potrzebuje angielskiego przed egzaminem. Czy prowadzi Pani zajęcia online?", 14],
  ["tutor", "Dzień dobry, tak, wszystkie moje lekcje mogą być online. Środa 17:00 pasuje?", 14],
  ["parent", "Pasuje, rezerwuję.", 13],
  ["tutor", "Kuba świetnie mówi, w środę zrobimy test próbny. Proszę przypomnieć mu o słuchawkach.", 3],
]);

// rodzic inwestora ↔ chemia (jeszcze bez lekcji)
await conversation(krzysztof, investorParent, [
  ["parent", "Dzień dobry, czy przygotowuje Pan do matury rozszerzonej z chemii? Córka zastanawia się nad medycyną.", 2],
  ["tutor", "Dzień dobry, tak, w tym roku mam 6 maturzystów. Na pierwszej lekcji zrobimy test diagnostyczny, a potem ustalimy plan na cały rok. Wolne mam poniedziałki i środy od 16:00.", 1],
], { unreadFor: "parent" });

// rodzic inwestora ↔ biologia (jeszcze bez lekcji, czeka na odpowiedź)
await conversation(natalia, investorParent, [["parent", "Dzień dobry, czy ma Pani jeszcze miejsca na biologię w soboty rano?", 0.2]]);

// korepetytor inwestora ↔ inni rodzice (z lekcjami i bez)
await conversation(investorTutor, rodzic3, [
  ["parent", "Dzień dobry, Filip pisze rozszerzoną maturę z matmy. Ma Pan poniedziałki?", 20],
  ["tutor", "Dzień dobry, poniedziałek 17:00 jest wolny. Zapraszam!", 20],
  ["parent", "Filip mówi, że pierwszy raz rozumie całki :) Dziękujemy.", 4],
]);
await conversation(investorTutor, rodzic5, [
  ["parent", "Czy dojeżdża Pan na Ursynów? Antek woli lekcje w domu.", 8],
  ["tutor", "Tak, Ursynów jest w moim zasięgu. Środa 16:00?", 8],
  ["parent", "Idealnie, rezerwacja zrobiona.", 7],
]);
await conversation(investorTutor, rodzic2, [
  ["parent", "Dzień dobry, syn jest w 2 klasie liceum i ma problemy z fizyką. Ile kosztuje lekcja u ucznia?", 1],
  ["tutor", "Dzień dobry, 65 zł za 60 minut, dojeżdżam w promieniu 10 km. Pierwsza lekcja może być próbna.", 0.9],
  ["parent", "A czy w soboty też Pan uczy?", 0.1],
], { unreadFor: "tutor" });
await conversation(investorTutor, rodzic4, [["parent", "Dzień dobry, czy uczy Pan też młodsze dzieci (2 klasa podstawówki)? Chodzi o tabliczkę mnożenia.", 0.3]], { unreadFor: "tutor" });

// --- sprzątanie powiadomień z zakładania (stare lekcje i wiadomości nie powinny dzwonić) --------------
const involved = [investorParent, investorTutor, katarzyna, krzysztof, natalia, rodzic2, rodzic3, rodzic4, rodzic5];
await must("powiadomienia", db.from("notifications").delete().in("user_id", involved).gte("created_at", started.toISOString()));

console.log("Gotowe: lekcje (przeszłe i nadchodzące), notatki, propozycja stałego terminu i rozmowy dla kont inwestora.");
