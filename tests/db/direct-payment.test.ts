import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let offeringId: string;
let day = 0;

/** Kolejny wolny termin w przyszłości (każdy test na innym dniu). */
function nextStart() {
  day += 1;
  return new Date(Date.UTC(2031, 0, 1, 15) + day * 86_400_000).toISOString();
}

async function book(opts: { start?: string; type?: "single" | "trial"; price?: number; payer?: string; student?: string } = {}) {
  const { rows } = await db.query<{ booking_id: string; lesson_id: string }>(
    "select * from public.create_direct_booking($1, $2, $3, $4, $5, 60::smallint, 'online', 'notatka', '', $6)",
    [opts.payer ?? f.parentId, opts.student ?? f.childId, offeringId, opts.type ?? "single", opts.start ?? nextStart(), opts.price ?? 8000],
  );
  return rows[0];
}

/** Lekcja odbyta i po oknie sporu (48 h). */
async function completeLongAgo(lessonId: string) {
  await db.query(
    "update public.lessons set starts_at = now() - interval '60 hours', ends_at = now() - interval '59 hours' where id = $1",
    [lessonId],
  );
  await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [lessonId, f.tutorId]);
}

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60)
     values ($1, 1, '{liceum}', '{online}', 8000) returning id`,
    [f.tutorId],
  );
  offeringId = rows[0].id;
});

describe("płatność bezpośrednio u korepetytora", () => {
  it("ustawienie online_payments istnieje i domyślnie jest włączone", async () => {
    const { rows } = await db.query<{ value: unknown }>("select value from public.settings where key = 'online_payments'");
    expect(rows[0].value).toBe(true);
  });

  it("rezerwacja od razu potwierdzona, bez płatności i prowizji, z ceną lekcji", async () => {
    const { booking_id, lesson_id } = await book();
    const { rows: b } = await db.query<{ pay_direct: boolean; status: string; total_amount: number }>(
      "select pay_direct, status, total_amount from public.bookings where id = $1",
      [booking_id],
    );
    expect(b[0]).toEqual({ pay_direct: true, status: "confirmed", total_amount: 8000 });
    const { rows: l } = await db.query<{
      status: string;
      price: number;
      platform_fee: number;
      tutor_net: number;
      payment_id: string | null;
      hold_expires_at: Date | null;
      meeting_url: string | null;
    }>("select status, price, platform_fee, tutor_net, payment_id, hold_expires_at, meeting_url from public.lessons where id = $1", [lesson_id]);
    expect(l[0]).toMatchObject({ status: "confirmed", price: 8000, platform_fee: 0, tutor_net: 8000, payment_id: null, hold_expires_at: null });
    expect(l[0].meeting_url).toBeTruthy();
    const { rows: p } = await db.query("select id from public.payments where booking_id = $1", [booking_id]);
    expect(p).toHaveLength(0);
  });

  it("te same sprawdzenia co przy płatności online: zajęty termin, cudze dziecko, darmowa lekcja", async () => {
    const start = nextStart();
    await book({ start });
    await expect(book({ start, student: f.siblingId })).rejects.toMatchObject({ code: "23P01" });
    await expect(book({ student: f.otherChildId })).rejects.toThrow(/student_not_owned/);
    await expect(book({ price: 0 })).rejects.toThrow(/direct_payment_needs_price/);
  });

  it("wypłata: nic do przelania, lekcja od razu rozliczona (paid_out bez przelewu)", async () => {
    const { lesson_id } = await book();
    await completeLongAgo(lesson_id);
    const { rows } = await db.query<{ lesson_id: string; tutor_net: number; ready: boolean }>(
      "select lesson_id, tutor_net, ready from public.payouts_due(500) where lesson_id = $1",
      [lesson_id],
    );
    expect(rows[0]).toEqual({ lesson_id, tutor_net: 0, ready: true });

    await db.query("select public.record_payout($1, '', 0)", [lesson_id]);
    const { rows: l } = await db.query<{ status: string; transfer_id: string | null }>(
      "select status, transfer_id from public.lessons where id = $1",
      [lesson_id],
    );
    expect(l[0]).toEqual({ status: "paid_out", transfer_id: null });
  });

  it("nie da się otworzyć sporu o pieniądze", async () => {
    const { lesson_id } = await book();
    await db.query(
      "update public.lessons set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' where id = $1",
      [lesson_id],
    );
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [lesson_id, f.tutorId]);
    await expect(db.query("select public.open_dispute($1, $2, 'other', '')", [lesson_id, f.parentId])).rejects.toThrow(
      /direct_payment_not_disputable/,
    );
  });

  it("odwołanie bez zwrotu (outcome free) zwalnia termin", async () => {
    const start = nextStart();
    const { booking_id, lesson_id } = await book({ start });
    await db.query("select public.cancel_lesson($1, $2, 'student', 'free')", [lesson_id, f.parentId]);
    const { rows } = await db.query<{ status: string }>("select status from public.bookings where id = $1", [booking_id]);
    expect(rows[0].status).toBe("cancelled");
    await expect(book({ start, student: f.siblingId })).resolves.toBeTruthy();
  });

  it("odblokowuje kontakt w rozmowie (strony muszą się umówić na płatność)", async () => {
    await db.query(
      "insert into public.conversations (tutor_id, parent_id) values ($1, $2) on conflict do nothing",
      [f.tutorId, f.otherParentId],
    );
    const { rows: kid } = await db.query<{ id: string }>("select id from public.students where parent_id = $1", [f.otherParentId]);
    await book({ payer: f.otherParentId, student: kid[0].id });
    const { rows } = await db.query<{ contact_unlocked: boolean }>(
      "select contact_unlocked from public.conversations where tutor_id = $1 and parent_id = $2",
      [f.tutorId, f.otherParentId],
    );
    expect(rows[0].contact_unlocked).toBe(true);
  });
});
