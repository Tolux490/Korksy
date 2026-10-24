import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

const fee = async (price: number, plan: string, source: string, started: string | null) =>
  (
    await db.query<{ fee: number }>("select public.compute_platform_fee($1, $2::public.tutor_plan, $3::public.student_source, $4::timestamptz) as fee", [
      price,
      plan,
      source,
      started,
    ])
  ).rows[0].fee;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

describe("okres startowy (tylko koszt płatności)", () => {
  it("opublikowany profil dostaje początek okresu startowego automatycznie, raz", async () => {
    const { rows } = await db.query<{ intro_started_at: string | null }>("select intro_started_at from public.tutors where id = $1", [f.tutorId]);
    expect(rows[0].intro_started_at).not.toBeNull();
    const first = rows[0].intro_started_at;
    await db.query("update public.tutors set status = 'paused' where id = $1", [f.tutorId]).catch(() => undefined);
    await db.query("update public.tutors set status = 'active' where id = $1", [f.tutorId]);
    const again = (await db.query<{ intro_started_at: string }>("select intro_started_at from public.tutors where id = $1", [f.tutorId])).rows[0];
    expect(again.intro_started_at).toEqual(first);
  });

  it("w okresie startowym: koszt płatności (1,5% + 1 zł) zamiast 15%", async () => {
    expect(await fee(10000, "free", "marketplace", daysAgo(3))).toBe(250);
    expect(await fee(10000, "free", "marketplace", daysAgo(40))).toBe(1500);
    expect(await fee(10000, "free", "marketplace", null)).toBe(1500);
  });

  it("data startu platformy (until) obejmuje wszystkich; darmowa lekcja zawsze 0", async () => {
    await db.query(`update public.settings set value = jsonb_set(value, '{until}', to_jsonb((now() + interval '7 days')::text)) where key = 'intro_offer'`);
    expect(await fee(10000, "free", "marketplace", daysAgo(400))).toBe(250);
    expect(await fee(0, "free", "marketplace", daysAgo(3))).toBe(0);
    await db.query(`update public.settings set value = jsonb_set(value, '{until}', 'null') where key = 'intro_offer'`);
  });

  it("Pro + własny uczeń po okresie startowym: też tylko koszt płatności (nie strata na lekcji)", async () => {
    expect(await fee(10000, "pro", "own", daysAgo(40))).toBe(250);
    expect(await fee(10000, "pro", "marketplace", daysAgo(40))).toBe(800);
  });
});
