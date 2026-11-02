/**
 * Dane startowe (SPEC.md M1): 20 fikcyjnych korepetytorów w Warszawie, 5 rodziców
 * z dziećmi, uczeń dorosły, konto podglądu dziecka i admin.
 *
 * Użytkowników tworzy przez Auth Admin API (a nie INSERT do auth.users), więc
 * działa tak samo na lokalnym Supabase i na projekcie w chmurze.
 *
 *   npm run db:seed
 *
 * Idempotentny: najpierw usuwa wszystkie konta z domeny @korkuj.test.
 * Hasło wszystkich kont: SEED_USER_PASSWORD z .env.local.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });

const SEED_DOMAIN = "korkuj.test";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Brak zmiennej ${name} w .env.local (wzór w .env.example).`);
    process.exit(1);
  }
  return value;
}

const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const password = requireEnv("SEED_USER_PASSWORD");

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

// Deterministyczny generator, żeby seed za każdym razem dawał te same dane.
let rngState = 20260928;
function rand() {
  rngState = (rngState * 1103515245 + 12345) % 2 ** 31;
  return rngState / 2 ** 31;
}
const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)];
const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

const DISTRICTS = [
  { name: "Mokotów", lat: 52.1935, lng: 21.0346 },
  { name: "Śródmieście", lat: 52.2319, lng: 21.0067 },
  { name: "Wola", lat: 52.2361, lng: 20.9606 },
  { name: "Ochota", lat: 52.2125, lng: 20.9722 },
  { name: "Żoliborz", lat: 52.2687, lng: 20.9828 },
  { name: "Praga-Południe", lat: 52.2395, lng: 21.0823 },
  { name: "Praga-Północ", lat: 52.2548, lng: 21.035 },
  { name: "Ursynów", lat: 52.1413, lng: 21.0325 },
  { name: "Bemowo", lat: 52.2545, lng: 20.911 },
  { name: "Bielany", lat: 52.2856, lng: 20.942 },
  { name: "Targówek", lat: 52.2911, lng: 21.0496 },
  { name: "Wilanów", lat: 52.165, lng: 21.088 },
] as const;

const TUTORS: { name: string; subjects: string[]; education: string }[] = [
  { name: "Anna Kowalczyk", subjects: ["matematyka", "fizyka"], education: "Matematyka, Uniwersytet Warszawski" },
  { name: "Piotr Wiśniewski", subjects: ["matematyka"], education: "Automatyka i robotyka, Politechnika Warszawska" },
  { name: "Katarzyna Lewandowska", subjects: ["angielski"], education: "Filologia angielska, UW" },
  { name: "Tomasz Zieliński", subjects: ["fizyka", "matematyka"], education: "Fizyka, UW" },
  { name: "Magdalena Szymańska", subjects: ["chemia", "biologia"], education: "Biotechnologia, SGGW" },
  { name: "Michał Woźniak", subjects: ["informatyka", "matematyka"], education: "Informatyka, PW" },
  { name: "Aleksandra Dąbrowska", subjects: ["polski", "historia"], education: "Filologia polska, UW" },
  { name: "Jakub Kozłowski", subjects: ["angielski", "hiszpanski"], education: "Lingwistyka stosowana, UW" },
  { name: "Natalia Jankowska", subjects: ["biologia"], education: "Biologia, UW" },
  { name: "Paweł Mazur", subjects: ["matematyka"], education: "Nauczyciel matematyki w liceum, 12 lat stażu" },
  { name: "Zuzanna Kwiatkowska", subjects: ["niemiecki", "angielski"], education: "Germanistyka, UW" },
  { name: "Krzysztof Krawczyk", subjects: ["chemia"], education: "Technologia chemiczna, PW" },
  { name: "Julia Piotrowska", subjects: ["polski"], education: "Egzaminatorka OKE, język polski" },
  { name: "Bartosz Grabowski", subjects: ["historia", "geografia"], education: "Historia, UW" },
  { name: "Weronika Nowakowska", subjects: ["angielski"], education: "CELTA, 6 lat w szkole językowej" },
  { name: "Marcin Pawłowski", subjects: ["fizyka"], education: "Fizyka techniczna, PW" },
  { name: "Karolina Michalska", subjects: ["matematyka", "chemia"], education: "Inżynieria materiałowa, PW" },
  { name: "Adam Król", subjects: ["informatyka"], education: "Programista, kursy maturalne z informatyki" },
  { name: "Ewa Wieczorek", subjects: ["geografia", "biologia"], education: "Geografia, UW" },
  { name: "Szymon Jabłoński", subjects: ["hiszpanski"], education: "Iberystyka, UW, rok w Madrycie" },
];

const LEVEL_SETS = [
  ["kl_4_8", "egzamin_8"],
  ["liceum", "matura_podst", "matura_rozsz"],
  ["egzamin_8", "liceum", "matura_podst"],
  ["kl_1_3", "kl_4_8"],
  ["studia", "dorosli"],
  ["liceum", "matura_rozsz", "studia"],
] as const;

const PARENTS = [
  { name: "Marta Nowicka", kids: [{ first_name: "Kasia", level: "egzamin_8" }] },
  { name: "Robert Adamczyk", kids: [{ first_name: "Olek", level: "liceum" }, { first_name: "Zosia", level: "kl_4_8" }] },
  { name: "Joanna Sikora", kids: [{ first_name: "Filip", level: "matura_rozsz" }] },
  { name: "Grzegorz Baran", kids: [{ first_name: "Hania", level: "kl_1_3" }] },
  { name: "Monika Rutkowska", kids: [{ first_name: "Antek", level: "matura_podst" }, { first_name: "Lena", level: "kl_4_8" }] },
] as const;

async function deleteSeedUsers(client: SupabaseClient) {
  let page = 1;
  const ids: string[] = [];
  for (;;) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    ids.push(...data.users.filter((u) => u.email?.endsWith(`@${SEED_DOMAIN}`)).map((u) => u.id));
    if (data.users.length < 200) break;
    page += 1;
  }
  for (const id of ids) {
    const { error } = await client.auth.admin.deleteUser(id);
    if (error) {
      throw new Error(
        `Nie mogę usunąć konta seed ${id}: ${error.message}. Jeśli ma rezerwacje, zresetuj bazę (npm run db:reset lub ponowne migracje).`,
      );
    }
  }
  return ids.length;
}

async function createUser(opts: {
  email: string;
  fullName: string;
  role: "parent" | "adult_student" | "tutor" | "admin" | "student_minor";
  password?: string;
}): Promise<string> {
  // student_minor i admin wymagają app_metadata (trigger nie przyjmie ich z user_metadata)
  const serverOnlyRole = opts.role === "admin" || opts.role === "student_minor";
  const { data, error } = await supabase.auth.admin.createUser({
    email: opts.email,
    password: opts.password ?? password,
    email_confirm: true,
    user_metadata: { full_name: opts.fullName, ...(serverOnlyRole ? {} : { role: opts.role }) },
    app_metadata: serverOnlyRole ? { role: opts.role } : {},
  });
  if (error || !data.user) throw new Error(`createUser ${opts.email}: ${error?.message}`);
  return data.user.id;
}

async function check<T>(
  label: string,
  promise: PromiseLike<{ data: T; error: { message: string } | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data as NonNullable<T>;
}

async function main() {
  console.log(`Seed → ${url}`);
  const removed = await deleteSeedUsers(supabase);
  if (removed) console.log(`Usunięto ${removed} poprzednich kont @${SEED_DOMAIN}`);

  const subjects = await check("subjects", supabase.from("subjects").select("id, slug"));
  const subjectId = new Map(subjects.map((s) => [s.slug as string, s.id as number]));
  if (subjectId.size !== 11) throw new Error("Brak przedmiotów — czy migracje zostały wgrane?");

  // admin ma osobne hasło (ADMIN_PASSWORD), żeby hasło testerów nie dawało dostępu do panelu admina
  await createUser({ email: `admin@${SEED_DOMAIN}`, fullName: "Admin Korkuj", role: "admin", password: process.env.ADMIN_PASSWORD || password });

  // --- korepetytorzy ---------------------------------------------------------
  for (const [i, t] of TUTORS.entries()) {
    const id = await createUser({ email: `korepetytor${i + 1}@${SEED_DOMAIN}`, fullName: t.name, role: "tutor" });
    const district = DISTRICTS[i % DISTRICTS.length];
    const first = t.name.split(" ")[0];

    const offerings = t.subjects.map((slug) => {
      const price60 = between(12, 30) * 500; // 60–150 zł w krokach 5 zł
      return {
        tutor_id: id,
        subject_id: subjectId.get(slug)!,
        levels: [...pick(LEVEL_SETS)],
        modes: pick([["online"], ["online", "at_tutor"], ["online", "at_student"], ["at_tutor", "at_student"]]),
        price_45: Math.round((price60 * 0.8) / 500) * 500,
        price_60: price60,
        price_90: Math.round((price60 * 1.45) / 500) * 500,
      };
    });
    const atTutor = offerings.some((o) => o.modes.includes("at_tutor"));
    const atStudent = offerings.some((o) => o.modes.includes("at_student"));
    // plan Pro tylko z prawdziwą subskrypcją Stripe; seed tworzy wszystkich na Free
    const plan = "free";

    await check(
      `tutor ${t.name}`,
      supabase
        .from("tutors")
        .update({
          status: "active",
          // tylko dane testowe: w M4 flaga pochodzi z webhooka Stripe account.updated
          payouts_enabled: true,
          bio:
            `Cześć, jestem ${first}. Uczę od ${between(2, 12)} lat, przygotowuję do egzaminów i pomagam nadrobić zaległości. ` +
            "Na lekcjach dużo ćwiczymy na zadaniach z arkuszy, a po każdej lekcji dostajesz krótką notatkę i zadanie domowe.",
          education: t.education,
          experience: `${between(20, 300)} przeprowadzonych lekcji, ${between(70, 98)}% uczniów zdało egzamin powyżej oczekiwań.`,
          city: "Warszawa",
          district: district.name,
          lat: district.lat + (rand() - 0.5) * 0.01,
          lng: district.lng + (rand() - 0.5) * 0.01,
          // spójnie z wymaganiami kreatora: adres dla lekcji u siebie, promień dla lekcji u ucznia
          address: atTutor ? `ul. Przykładowa ${between(1, 99)}, Warszawa` : null,
          travel_radius_km: atStudent ? pick([3, 5, 10]) : null,
          cancellation_window_h: pick([12, 24, 24, 24, 48]),
          buffer_min: pick([0, 10, 15]),
          trial_price_pct: pick([null, 0, 50, 100]),
          // bez ocen: opinie powstają dopiero po opłaconych lekcjach (M5–M7)
          rating_avg: null,
          rating_count: 0,
          // trafność do czasu crona rankingu (M7): losowa baza + premia Pro z wag rank_weights
          rank_score: Number((0.2 + rand() * 0.6).toFixed(3)),
          is_verified: rand() > 0.4,
          plan,
          terms_accepted_at: new Date().toISOString(),
        })
        .eq("id", id),
    );
    await check(`offerings ${t.name}`, supabase.from("tutor_offerings").insert(offerings));

    const rules: { tutor_id: string; weekday: number; start_time: string; end_time: string }[] = [];
    for (let weekday = 1; weekday <= 5; weekday += 1) {
      if (rand() < 0.3) continue;
      const start = between(14, 17);
      rules.push({ tutor_id: id, weekday, start_time: `${start}:00`, end_time: `${start + between(2, 4)}:00` });
    }
    if (rand() < 0.5) rules.push({ tutor_id: id, weekday: 6, start_time: "09:00", end_time: "13:00" });
    await check(`availability ${t.name}`, supabase.from("availability_rules").insert(rules));
  }

  // --- rodzice i dzieci ------------------------------------------------------
  let firstChildId: string | undefined;
  for (const [i, p] of PARENTS.entries()) {
    const id = await createUser({ email: `rodzic${i + 1}@${SEED_DOMAIN}`, fullName: p.name, role: "parent" });
    const kids = await check(
      `kids ${p.name}`,
      supabase
        .from("students")
        .insert(p.kids.map((k) => ({ ...k, parent_id: id })))
        .select("id"),
    );
    firstChildId ??= kids[0].id as string;
  }

  // konto podglądu dla pierwszego dziecka (Kasia, rodzic1)
  const minorId = await createUser({ email: `dziecko1@${SEED_DOMAIN}`, fullName: "Kasia", role: "student_minor" });
  await check("link minor", supabase.from("students").update({ user_id: minorId }).eq("id", firstChildId!));

  await createUser({ email: `uczen1@${SEED_DOMAIN}`, fullName: "Marek Dorosły", role: "adult_student" });

  // pusty szkic do przejścia kreatora od zera (M2)
  await createUser({ email: `nowy-korepetytor@${SEED_DOMAIN}`, fullName: "Nowy Korepetytor", role: "tutor" });

  console.log(
    [
      "Gotowe:",
      `  admin@${SEED_DOMAIN}`,
      `  korepetytor1..${TUTORS.length}@${SEED_DOMAIN}`,
      `  rodzic1..${PARENTS.length}@${SEED_DOMAIN}`,
      `  uczen1@${SEED_DOMAIN}, dziecko1@${SEED_DOMAIN}`,
      `  nowy-korepetytor@${SEED_DOMAIN} (szkic — do przejścia kreatora)`,
      "Hasła: SEED_USER_PASSWORD (konta testowe), ADMIN_PASSWORD (admin) z .env.local",
      "Konta pokazowe (rodzic@, korepetytor@): npx tsx scripts/demo-accounts.mts",
    ].join("\n"),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
