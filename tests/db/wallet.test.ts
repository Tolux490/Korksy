import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let offeringId: string;
let n = 0;
const HOUR = 3_600_000;

const nextStart = () => {
  n += 1;
  return new Date(Date.now() + 300 * HOUR + n * 3 * HOUR).toISOString();
};

async function hold(type: "single" | "trial" = "single", price = 8000) {
  const { rows } = await db.query<{ booking_id: string; lesson_id: string; payment_id: string }>(
    `select * from public.create_booking_hold($1, $2, $3, $4, $5, 60::smallint, 'online', null, null, $6, 1200, $6 - 1200, 35)`,
    [f.parentId, f.childId, offeringId, type, nextStart(), price],
  );
  return rows[0];
}

async function cardPaidLesson() {
  const h = await hold();
  await db.query("select * from public.confirm_booking_payment($1, $2, $3, $4, 'card', 8000)", [h.booking_id, `cs_${h.booking_id}`, `pi_${h.booking_id}`, `ch_${h.booking_id}`]);
  return h;
}

const balance = async (payer = f.parentId) =>
  (await db.query<{ b: number }>("select public.wallet_balance($1) as b", [payer])).rows[0].b;
const status = async (lessonId: string) =>
  (await db.query<{ status: string }>("select status from public.lessons where id = $1", [lessonId])).rows[0].status;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60) values ($1, 1, '{liceum}', '{online}', 8000) returning id`,
    [f.tutorId],
  );
  offeringId = rows[0].id;
});

describe("nowy cennik", () => {
  it("Pro: 8% od ucznia z wyszukiwarki, od własnego tylko koszt płatności (1,5% + 1 zł); Free: 15% i 5% + 1 zł", async () => {
    const fee = async (plan: string, source: string) =>
      (await db.query<{ fee: number }>("select public.compute_platform_fee(8000, $1, $2) as fee", [plan, source])).rows[0].fee;
    expect(await fee("free", "marketplace")).toBe(1200);
    expect(await fee("free", "own")).toBe(500);
    expect(await fee("pro", "marketplace")).toBe(640);
    expect(await fee("pro", "own")).toBe(220);
    const price = await db.query<{ value: number }>("select value from public.settings where key = 'pro_monthly_price_grosze'");
    expect(Number(price.rows[0].value)).toBe(12900);
  });
});

describe("saldo", () => {
  it("zwrot za odwołaną lekcję na saldo, jeden raz", async () => {
    const h = await cardPaidLesson();
    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [h.lesson_id, f.parentId]);
    const first = await db.query<{ v: number }>("select public.wallet_credit_lesson($1, 8000) as v", [h.lesson_id]);
    const again = await db.query<{ v: number }>("select public.wallet_credit_lesson($1, 8000) as v", [h.lesson_id]);
    expect([first.rows[0].v, again.rows[0].v]).toEqual([8000, 0]);
    expect(await balance()).toBe(8000);
    // płatność kartą zostaje opłacona (pieniądze nie wróciły do Stripe)
    const p = await db.query<{ status: string }>("select status from public.payments where id = (select payment_id from public.lessons where id = $1)", [h.lesson_id]);
    expect(p.rows[0].status).toBe("succeeded");
  });

  it("płacę saldem za pojedynczą lekcję: lekcja potwierdzona, saldo maleje, płatność bez Stripe", async () => {
    const h = await hold();
    const { rows } = await db.query<{ outcome: string }>("select * from public.wallet_pay_booking($1, $2)", [h.booking_id, f.parentId]);
    expect(rows.map((r) => r.outcome)).toEqual(["confirmed"]);
    expect(await status(h.lesson_id)).toBe("confirmed");
    expect(await balance()).toBe(0);
    const p = await db.query<{ method: string; status: string; stripe_payment_intent_id: string | null }>(
      "select method, status, stripe_payment_intent_id from public.payments where booking_id = $1",
      [h.booking_id],
    );
    expect(p.rows[0]).toEqual({ method: "wallet", status: "succeeded", stripe_payment_intent_id: null });
  });

  it("za mało na saldzie albo cudza rezerwacja: odmowa", async () => {
    const h = await hold();
    await expect(db.query("select * from public.wallet_pay_booking($1, $2)", [h.booking_id, f.parentId])).rejects.toThrow(/insufficient_balance/);
    await expect(db.query("select * from public.wallet_pay_booking($1, $2)", [h.booking_id, f.otherParentId])).rejects.toThrow(/not_booking_payer/);
  });

  it("lekcja opłacona saldem odwołana: znów na saldo; wypłata korepetytora gotowa bez obciążenia karty", async () => {
    // saldo z odwołanej lekcji kartą
    const paid = await cardPaidLesson();
    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [paid.lesson_id, f.parentId]);
    await db.query("select public.wallet_credit_lesson($1, 8000)", [paid.lesson_id]);

    const h = await hold();
    await db.query("select * from public.wallet_pay_booking($1, $2)", [h.booking_id, f.parentId]);
    // lekcja się odbyła 3 dni temu → w kolejce wypłat i gotowa (płatność saldem)
    await db.query("update public.tutors set stripe_account_id = 'acct_test_wallet', payouts_enabled = true where id = $1", [f.tutorId]);
    await db.query(
      "update public.lessons set starts_at = now() - interval '73 hours', ends_at = now() - interval '72 hours' where id = $1",
      [h.lesson_id],
    );
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [h.lesson_id, f.tutorId]);
    const due = await db.query<{ lesson_id: string; ready: boolean; charge_id: string | null }>("select * from public.payouts_due(500)");
    expect(due.rows.find((r) => r.lesson_id === h.lesson_id)).toMatchObject({ ready: true, charge_id: null });
  });

  it("wypłata salda: tylko z płatności bez aktywnych lekcji; zapis zmniejsza saldo i oznacza zwrot", async () => {
    const active = await cardPaidLesson(); // aktywna lekcja → nie źródło
    const cancelled = await cardPaidLesson();
    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [cancelled.lesson_id, f.parentId]);
    await db.query("select public.wallet_credit_lesson($1, 8000)", [cancelled.lesson_id]);

    const { rows } = await db.query<{ payment_id: string; refundable: number }>("select * from public.wallet_cashout_sources($1)", [f.parentId]);
    const ids = rows.map((r) => r.payment_id);
    const pay = async (lessonId: string) =>
      (await db.query<{ id: string }>("select payment_id as id from public.lessons where id = $1", [lessonId])).rows[0].id;
    expect(ids).toContain(await pay(cancelled.lesson_id));
    expect(ids).not.toContain(await pay(active.lesson_id));

    const before = await balance();
    await db.query("select public.wallet_record_cashout($1, $2, 3000, 're_test_1')", [f.parentId, await pay(cancelled.lesson_id)]);
    await db.query("select public.wallet_record_cashout($1, $2, 3000, 're_test_1')", [f.parentId, await pay(cancelled.lesson_id)]); // idempotentne
    expect(await balance()).toBe(before - 3000);
    const p = await db.query<{ status: string }>("select status from public.payments where id = $1", [await pay(cancelled.lesson_id)]);
    expect(p.rows[0].status).toBe("partially_refunded");
    await expect(
      db.query("select public.wallet_record_cashout($1, $2, 999999, 're_test_2')", [f.parentId, await pay(cancelled.lesson_id)]),
    ).rejects.toThrow(/insufficient_balance/);
  });

  it("historię salda widzi tylko właściciel; zapis tylko serwer", async () => {
    const own = await as(db, "authenticated", f.parentId, async (tx) => (await tx.query("select id from public.wallet_entries")).rows.length);
    const other = await as(db, "authenticated", f.otherParentId, async (tx) => (await tx.query("select id from public.wallet_entries")).rows.length);
    expect(own).toBeGreaterThan(0);
    expect(other).toBe(0);
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("insert into public.wallet_entries (payer_id, amount, kind) values ($1, 100000, 'adjustment')", [f.parentId]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});
