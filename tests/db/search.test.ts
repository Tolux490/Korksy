import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import cases from "../fixtures/contact-info.json";
import { as, createDb, createUser } from "./harness";

let db: PGlite;

/** Literał tablicy Postgresa — PGlite nie serializuje tablic JS. */
const pgArray = (values: unknown[]) => `{${values.join(",")}}`;
const ids: Record<string, string> = {};

interface TutorSpec {
  key: string;
  name: string;
  city: string;
  district: string | null;
  lat: number;
  lng: number;
  rating: number | null;
  rank: number;
  verified?: boolean;
  trial?: number | null;
  status?: string;
  vacation?: boolean;
  offerings: { subject: string; levels: string[]; modes: string[]; price60?: number; price45?: number }[];
  rules?: { weekday: number; start: string; end: string }[];
}

const TUTORS: TutorSpec[] = [
  {
    key: "anna",
    name: "Anna Mat",
    city: "Warszawa",
    district: "Mokotów",
    lat: 52.1935,
    lng: 21.0346,
    rating: 4.9,
    rank: 0.9,
    verified: true,
    trial: 0,
    offerings: [{ subject: "matematyka", levels: ["liceum", "matura_rozsz"], modes: ["online", "at_tutor"], price60: 12000 }],
    rules: [{ weekday: 2, start: "16:00", end: "20:00" }],
  },
  {
    key: "piotr",
    name: "Piotr Fiz",
    city: "Warszawa",
    district: "Wola",
    lat: 52.2361,
    lng: 20.9606,
    rating: 4.5,
    rank: 0.5,
    offerings: [
      { subject: "fizyka", levels: ["liceum"], modes: ["online"], price60: 9000 },
      { subject: "matematyka", levels: ["kl_4_8"], modes: ["at_student"], price45: 6000 },
    ],
    rules: [{ weekday: 6, start: "09:00", end: "12:00" }],
  },
  {
    key: "ola",
    name: "Ola Ang",
    city: "Kraków",
    district: null,
    lat: 50.0647,
    lng: 19.945,
    rating: null,
    rank: 0.7,
    offerings: [{ subject: "angielski", levels: ["dorosli"], modes: ["online"], price60: 7000 }],
  },
  {
    key: "draft",
    name: "Szkic Mat",
    city: "Warszawa",
    district: "Mokotów",
    lat: 52.19,
    lng: 21.03,
    rating: 5,
    rank: 1,
    status: "draft",
    offerings: [{ subject: "matematyka", levels: ["liceum"], modes: ["online"], price60: 5000 }],
  },
  {
    key: "urlop",
    name: "Urlop Mat",
    city: "Warszawa",
    district: "Mokotów",
    lat: 52.19,
    lng: 21.03,
    rating: 5,
    rank: 1,
    vacation: true,
    offerings: [{ subject: "matematyka", levels: ["liceum"], modes: ["online"], price60: 5000 }],
  },
];

beforeAll(async () => {
  db = await createDb();
  for (const t of TUTORS) {
    const id = await createUser(db, { email: `${t.key}@test.pl`, fullName: t.name, role: "tutor" });
    ids[t.key] = id;
    await db.query(
      `update public.tutors set status = $2, city = $3, district = $4, lat = $5, lng = $6, rating_avg = $7,
         rank_score = $8, is_verified = $9, trial_price_pct = $10, vacation_mode = $11, payouts_enabled = true where id = $1`,
      [id, t.status ?? "active", t.city, t.district, t.lat, t.lng, t.rating, t.rank, t.verified ?? false, t.trial ?? null, t.vacation ?? false],
    );
    for (const o of t.offerings) {
      await db.query(
        `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_45, price_60)
         values ($1, (select id from public.subjects where slug = $2), $3, $4, $5, $6)`,
        [id, o.subject, pgArray(o.levels), pgArray(o.modes), o.price45 ?? null, o.price60 ?? null],
      );
    }
    for (const r of t.rules ?? []) {
      await db.query(
        "insert into public.availability_rules (tutor_id, weekday, start_time, end_time) values ($1, $2, $3, $4)",
        [id, r.weekday, r.start, r.end],
      );
    }
  }
});

type Row = { id: string; price_from: number; total_count: number; subjects: string[]; distance_km: number | null };

async function search(params: Record<string, unknown> = {}): Promise<string[]> {
  return (await searchRows(params)).map((r) => Object.entries(ids).find(([, id]) => id === r.id)![0]);
}

async function searchRows(params: Record<string, unknown> = {}): Promise<Row[]> {
  const names = Object.keys(params);
  const args = names.map((name, i) => `p_${name} => $${i + 1}`).join(", ");
  return as(db, "anon", null, async (tx) => (await tx.query<Row>(`select * from public.search_tutors(${args})`, Object.values(params).map((v) => (Array.isArray(v) ? pgArray(v) : v)))).rows);
}

describe("search_tutors", () => {
  it("anonim widzi tylko aktywnych, nie na urlopie; domyślnie wg trafności", async () => {
    expect(await search()).toEqual(["anna", "ola", "piotr"]);
  });

  it("filtr: przedmiot + miasto (SEO)", async () => {
    expect(await search({ subject: "matematyka", city: "warszawa" })).toEqual(["anna", "piotr"]);
    expect(await search({ subject: "matematyka", city: "warszawa", district: "mokotow" })).toEqual(["anna"]);
    expect(await search({ city: "krakow" })).toEqual(["ola"]);
  });

  it("filtr: cena za 60 min (45 min przeliczone na 60)", async () => {
    // Piotr: matematyka 60 zł/45 min = 80 zł/60 min
    expect(await search({ subject: "matematyka", price_max: 8000 })).toEqual(["piotr"]);
    expect(await search({ subject: "matematyka", price_max: 7999 })).toEqual([]);
    const [piotr] = await searchRows({ subject: "matematyka", price_max: 8000 });
    expect(piotr.price_from).toBe(8000);
  });

  it("cena od = najtańsza pasująca oferta", async () => {
    const rows = await searchRows({ city: "warszawa" });
    const piotr = rows.find((r) => r.id === ids.piotr)!;
    expect(piotr.price_from).toBe(8000);
    expect(piotr.subjects).toEqual(["Fizyka", "Matematyka"]);
  });

  it("filtr: poziom i forma zajęć", async () => {
    expect(await search({ level: "matura_rozsz" })).toEqual(["anna"]);
    expect(await search({ mode: "at_student" })).toEqual(["piotr"]);
    expect(await search({ subject: "matematyka", mode: "online" })).toEqual(["anna"]);
  });

  it("filtr: dni tygodnia i pory dnia", async () => {
    expect(await search({ weekdays: [2] })).toEqual(["anna"]);
    expect(await search({ day_parts: ["rano"] })).toEqual(["piotr"]);
    expect(await search({ weekdays: [2], day_parts: ["rano"] })).toEqual([]);
    expect(await search({ day_parts: ["wieczor"] })).toEqual(["anna"]);
  });

  it("filtr: ocena, weryfikacja, lekcja próbna", async () => {
    expect(await search({ min_rating: 4.6 })).toEqual(["anna"]);
    expect(await search({ verified: true })).toEqual(["anna"]);
    expect(await search({ trial: true })).toEqual(["anna"]);
  });

  it("filtr: promień od punktu", async () => {
    // centrum Mokotowa: Anna ~0 km, Piotr (Wola) ~6 km
    const near = { lat: 52.1935, lng: 21.0346 };
    expect(await search({ ...near, radius_km: 3 })).toEqual(["anna"]);
    expect(await search({ ...near, radius_km: 10 })).toEqual(["anna", "piotr"]);
    const rows = await searchRows({ ...near, radius_km: 10, sort: "distance" });
    expect(rows[1].distance_km).toBeGreaterThan(4);
  });

  it("sortowanie: cena rosnąco, ocena", async () => {
    expect(await search({ sort: "price" })).toEqual(["ola", "piotr", "anna"]);
    expect(await search({ sort: "rating" })).toEqual(["anna", "piotr", "ola"]);
  });

  it("paginacja z łączną liczbą wyników", async () => {
    const rows = await searchRows({ limit: 2, offset: 2 });
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].total_count)).toBe(3);
  });

  it("ukrywa korepetytorów bez podłączonych wypłat Stripe (od M4 ustawienie domyślnie włączone)", async () => {
    await db.query("update public.tutors set payouts_enabled = false where id = any($1)", [pgArray([ids.anna, ids.piotr])]);
    expect(await search()).toEqual(["ola"]);
    await db.query("update public.settings set value = 'false' where key = 'search_requires_payouts'");
    expect(await search()).toEqual(["anna", "ola", "piotr"]);
    await db.query("update public.settings set value = 'true' where key = 'search_requires_payouts'");
    await db.query("update public.tutors set payouts_enabled = true where id = any($1)", [pgArray([ids.anna, ids.piotr])]);
  });
});

describe("tutor_availability_summary", () => {
  it("zwraca dni i pory bez dokładnych godzin", async () => {
    const rows = await as(db, "anon", null, async (tx) =>
      (await tx.query("select * from public.tutor_availability_summary($1)", [ids.anna])).rows,
    );
    expect(rows).toEqual([{ weekday: 2, rano: false, popoludnie: true, wieczor: true }]);
  });

  it("nie ujawnia grafiku nieaktywnego korepetytora", async () => {
    const rows = await as(db, "anon", null, async (tx) =>
      (await tx.query("select * from public.tutor_availability_summary($1)", [ids.draft])).rows,
    );
    expect(rows).toEqual([]);
  });
});

describe("find_contact_info (SQL, te same przypadki co TS)", () => {
  for (const { text, kind } of cases) {
    it(`${kind ?? "brak"}: ${text}`, async () => {
      const { rows } = await db.query<{ kind: string | null }>("select public.find_contact_info($1) as kind", [text]);
      expect(rows[0].kind).toBe(kind);
    });
  }

  it("baza odrzuca bio z numerem telefonu, nawet z pominięciem aplikacji", async () => {
    await expect(
      as(db, "authenticated", ids.anna, (tx) =>
        tx.query("update public.tutors set bio = 'Dzwoń 600 700 800' where id = $1", [ids.anna]),
      ),
    ).rejects.toThrow(/tutors_bio_no_contact/);
  });

  it("baza odrzuca zdjęcie spoza własnego folderu w buckecie", async () => {
    await expect(
      as(db, "authenticated", ids.anna, (tx) =>
        tx.query("update public.tutors set photo_url = 'https://evil.example/pixel.png' where id = $1", [ids.anna]),
      ),
    ).rejects.toThrow(/tutors_photo_url_check/);
    const ok = `https://x.supabase.co/storage/v1/object/public/tutor-photos/${ids.anna}/a.jpg`;
    await expect(
      as(db, "authenticated", ids.anna, (tx) =>
        tx.query("update public.tutors set photo_url = $2 where id = $1", [ids.anna, ok]),
      ),
    ).resolves.toBeDefined();
  });

  it("wideo tylko z YouTube", async () => {
    await expect(
      db.query("update public.tutors set video_url = 'https://vimeo.com/123' where id = $1", [ids.anna]),
    ).rejects.toThrow(/tutors_video_url_check/);
    await db.query("update public.tutors set video_url = 'https://youtu.be/dQw4w9WgXcQ' where id = $1", [ids.anna]);
  });
});

describe("search_tutors: szukanie po tekście", () => {
  it("każde słowo musi pasować do imienia, opisu albo przedmiotów; wielkość liter bez znaczenia", async () => {
    expect(await search({ query: "fizyka" })).toEqual(["piotr"]);
    expect(await search({ query: "ANNA" })).toEqual(["anna"]);
    expect(await search({ query: "matematyka piotr" })).toEqual(["piotr"]);
    expect(await search({ query: "matematyka kraków" })).toEqual([]);
    expect(await search({ query: "   " })).toEqual(["anna", "ola", "piotr"]);
  });
});

describe("storage: zdjęcia korepetytorów", () => {
  it("korepetytor zapisuje tylko do własnego folderu", async () => {
    await as(db, "authenticated", ids.anna, (tx) =>
      tx.query("insert into storage.objects (bucket_id, name) values ('tutor-photos', $1)", [`${ids.anna}/a.jpg`]),
    );
    await expect(
      as(db, "authenticated", ids.anna, (tx) =>
        tx.query("insert into storage.objects (bucket_id, name) values ('tutor-photos', $1)", [`${ids.piotr}/a.jpg`]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
