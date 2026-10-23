import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { generateSlots, type SlotInputs } from "@/lib/slots";
import { as, createDb, type Fixture, insertLesson, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  await db.query(
    `insert into public.availability_rules (tutor_id, weekday, start_time, end_time)
     values ($1, 1, '16:00', '18:00')`,
    [f.tutorId],
  );
  await db.query(
    `insert into public.availability_exceptions (tutor_id, date, type, start_time, end_time)
     values ($1, '2030-01-14', 'blocked', null, null), ($1, '2030-01-26', 'extra', '10:00', '12:00')`,
    [f.tutorId],
  );
  // poniedziałek 7.01.2030, 16:30–17:30 czasu polskiego = 15:30–16:30 UTC (zima)
  await insertLesson(db, f, { start: "2030-01-07T15:30:00Z", end: "2030-01-07T16:30:00Z", status: "confirmed" });
  await insertLesson(db, f, { start: "2030-01-21T15:00:00Z", end: "2030-01-21T16:00:00Z", status: "held" });
  // wygasła i odwołana lekcja nie blokują terminu
  const expired = await insertLesson(db, f, { start: "2030-01-28T15:00:00Z", end: "2030-01-28T16:00:00Z", status: "held" });
  await db.query("select public.transition_lesson($1, 'expired', null)", [expired]);
});

async function inputs(role: "anon" | "authenticated", userId: string | null, tutorId = f.tutorId) {
  return as(db, role, userId, async (tx) => {
    const { rows } = await tx.query<{ slot_inputs: SlotInputs | null }>(
      "select public.slot_inputs($1, '2030-01-01T00:00:00Z', '2030-02-01T00:00:00Z')",
      [tutorId],
    );
    return rows[0].slot_inputs;
  });
}

describe("slot_inputs", () => {
  it("anonim dostaje grafik, wyjątki i zajęte przedziały aktywnego korepetytora", async () => {
    const data = await inputs("anon", null);
    expect(data?.rules).toEqual([{ weekday: 1, start: "16:00", end: "18:00" }]);
    expect(data?.exceptions).toEqual([
      { date: "2030-01-14", type: "blocked", start: null, end: null },
      { date: "2030-01-26", type: "extra", start: "10:00", end: "12:00" },
    ]);
    expect(data?.busy).toEqual([
      { start: "2030-01-07T15:30:00Z", end: "2030-01-07T16:30:00Z" },
      { start: "2030-01-21T15:00:00Z", end: "2030-01-21T16:00:00Z" },
    ]);
    expect(data?.settings).toEqual({ buffer_min: 0, min_notice_h: 12, max_horizon_days: 56, slot_step_min: 30 });
  });

  it("nie zawiera danych uczniów ani statusów", async () => {
    const json = JSON.stringify(await inputs("anon", null));
    expect(json).not.toMatch(/student|Kasia|confirmed|held/);
  });

  it("nieaktywny korepetytor: anonim nic nie dostaje, właściciel tak", async () => {
    expect(await inputs("anon", null, f.otherTutorId)).toBeNull();
    expect(await inputs("authenticated", f.otherTutorId, f.otherTutorId)).not.toBeNull();
  });

  it("odrzuca zbyt długi zakres (ochrona przed ciężkimi zapytaniami)", async () => {
    const { rows } = await db.query<{ r: unknown }>(
      "select public.slot_inputs($1, '2030-01-01', '2030-06-01') as r",
      [f.tutorId],
    );
    expect(rows[0].r).toBeNull();
  });

  it("razem z algorytmem: zajęta lekcja, urlop i dodatkowe godziny", async () => {
    const data = (await inputs("anon", null))!;
    const days = generateSlots(data, {
      durationMin: 60,
      fromDate: "2030-01-07",
      toDate: "2030-01-28",
      now: new Date("2030-01-01T00:00:00Z"), // horyzont 56 dni obejmuje cały zakres
    });
    const byDate = Object.fromEntries(days.map((d) => [d.date, d.slots]));
    expect(byDate["2030-01-07"]).toEqual([]); // 16:30–17:30 zajęte → 16:00, 16:30, 17:00 kolidują
    expect(byDate["2030-01-14"]).toEqual([]); // urlop
    expect(byDate["2030-01-26"]).toEqual(["2030-01-26T09:00:00.000Z", "2030-01-26T09:30:00.000Z", "2030-01-26T10:00:00.000Z"]);
    expect(byDate["2030-01-21"]).toEqual(["2030-01-21T16:00:00.000Z"]); // held 16:00–17:00 blokuje, 17:00 wolne
    expect(byDate["2030-01-28"]).toHaveLength(3); // wygasła blokada zwalnia termin
  });
});

describe("wyjątki: zapis przez korepetytora", () => {
  it("jeden urlop na dzień", async () => {
    await expect(
      db.query(
        "insert into public.availability_exceptions (tutor_id, date, type) values ($1, '2030-01-14', 'blocked')",
        [f.tutorId],
      ),
    ).rejects.toThrow(/availability_exceptions_full_day_idx/);
  });

  it("korepetytor nie dopisze wyjątku innemu", async () => {
    await expect(
      as(db, "authenticated", f.tutorId, (tx) =>
        tx.query("insert into public.availability_exceptions (tutor_id, date, type) values ($1, '2030-02-01', 'blocked')", [
          f.otherTutorId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("token iCal widzi tylko właściciel", async () => {
    const own = await as(db, "authenticated", f.tutorId, async (tx) =>
      (await tx.query<{ ical_token: string }>("select ical_token from public.tutors where id = $1", [f.tutorId])).rows,
    );
    expect(own[0].ical_token).toMatch(/^[0-9a-f-]{36}$/);
    const cols = await as(db, "anon", null, async (tx) =>
      (await tx.query("select * from public.public_tutors limit 1")).fields.map((c) => c.name),
    );
    expect(cols).not.toContain("ical_token");
  });
});
