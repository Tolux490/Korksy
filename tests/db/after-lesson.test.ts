import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser, type Fixture, insertLesson, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;
let adminId: string;
let n = 0;
/** lekcja → jej korepetytor */
const tutors = new Map<string, string>();
const tutorOf = (lessonId: string) => tutors.get(lessonId)!;

/**
 * Lekcja w statusie confirmed, zaczynająca się dokładnie `hours` godzin od teraz (ujemne = w przeszłości).
 * Każda lekcja ma własnego korepetytora, więc terminy nie kolidują i nie trzeba ich rozsuwać w czasie.
 */
async function lesson(hours: number, opts: { price?: number; tutorId?: string } = {}) {
  n += 1;
  const tutorId = opts.tutorId ?? (await createUser(db, { email: `t${n}@after.pl`, fullName: `Tutor ${n}`, role: "tutor" }));
  await db.query("update public.tutors set status = 'active' where id = $1", [tutorId]);
  const booking = await db.query<{ id: string }>(
    `insert into public.bookings (payer_id, tutor_id, student_id, type, duration_min, mode, total_amount)
     values ($1, $2, $3, 'single', 60, 'online', 8000) returning id`,
    [f.parentId, tutorId, f.childId],
  );
  const start = new Date(Date.now() + hours * 3_600_000);
  const end = new Date(start.getTime() + 3_600_000);
  const id = await insertLesson(db, { bookingId: booking.rows[0].id, tutorId, childId: f.childId }, {
    start: start.toISOString(),
    end: end.toISOString(),
    status: "confirmed",
  });
  tutors.set(id, tutorId);
  if (opts.price !== undefined) await db.query("update public.lessons set price = $2, platform_fee = 0, tutor_net = $2 where id = $1", [id, opts.price]);
  else await db.query("update public.lessons set platform_fee = 1200, tutor_net = 6800 where id = $1", [id]);
  return id;
}

async function status(id: string) {
  const { rows } = await db.query<{ status: string; completion_reason: string | null; cancelled_by: string | null }>(
    "select status, completion_reason, cancelled_by from public.lessons where id = $1",
    [id],
  );
  return rows[0];
}

/** Przesuwa lekcję w czasie (np. żeby minęło okno sporu). */
async function shift(id: string, hours: number) {
  await db.query(
    "update public.lessons set starts_at = starts_at + make_interval(hours => $2), ends_at = ends_at + make_interval(hours => $2) where id = $1",
    [id, hours],
  );
}

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  adminId = await createUser(db, { email: "admin@t.pl", fullName: "Admin", appRole: "admin" });
});

describe("cancel_lesson", () => {
  it("uczeń ponad W h przed: cancelled, bez zmian licznika korepetytora", async () => {
    const id = await lesson(72);
    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [id, f.parentId]);
    expect(await status(id)).toMatchObject({ status: "cancelled", cancelled_by: f.parentId });
    const t = await db.query<{ cancellation_count: number }>("select cancellation_count from public.tutors where id = $1", [tutorOf(id)]);
    expect(t.rows[0].cancellation_count).toBe(0);
  });

  it("uczeń poniżej W h: completed (late_cancel) — korepetytor dostanie zapłatę", async () => {
    const id = await lesson(3);
    await db.query("select public.cancel_lesson($1, $2, 'student', 'late_cancel')", [id, f.parentId]);
    expect(await status(id)).toMatchObject({ status: "completed", completion_reason: "late_cancel", cancelled_by: f.parentId });
  });

  it("korepetytor: cancelled i +1 do licznika odwołań", async () => {
    const id = await lesson(5);
    await db.query("select public.cancel_lesson($1, $2, 'tutor', 'refund')", [id, tutorOf(id)]);
    expect((await status(id)).status).toBe("cancelled");
    const t = await db.query<{ cancellation_count: number }>("select cancellation_count from public.tutors where id = $1", [tutorOf(id)]);
    expect(t.rows[0].cancellation_count).toBe(1);
  });

  it("odmowy: obcy rodzic, obcy korepetytor, korepetytor z late_cancel, uczeń po starcie, lekcja już odwołana", async () => {
    const id = await lesson(48);
    await expect(db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [id, f.otherParentId])).rejects.toThrow(/not_lesson_payer/);
    await expect(db.query("select public.cancel_lesson($1, $2, 'tutor', 'refund')", [id, f.otherTutorId])).rejects.toThrow(/not_lesson_tutor/);
    await expect(db.query("select public.cancel_lesson($1, $2, 'tutor', 'late_cancel')", [id, tutorOf(id)])).rejects.toThrow(/invalid_outcome/);
    const started = await lesson(-0.5);
    await expect(db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [started, f.parentId])).rejects.toThrow(/lesson_started/);
    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [id, f.parentId]);
    await expect(db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [id, f.parentId])).rejects.toThrow(/lesson_not_cancellable/);
  });
});

describe("mark_lesson_outcome i auto_complete_lessons", () => {
  it("korepetytor po lekcji: odbyła się / uczeń nie przyszedł", async () => {
    const a = await lesson(-2);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [a, tutorOf(a)]);
    expect(await status(a)).toMatchObject({ status: "completed", completion_reason: "attended" });
    const b = await lesson(-2);
    await db.query("select public.mark_lesson_outcome($1, $2, 'student_no_show')", [b, tutorOf(b)]);
    expect(await status(b)).toMatchObject({ status: "completed", completion_reason: "student_no_show" });
  });

  it("nie przed startem i nie cudza lekcja", async () => {
    const future = await lesson(10);
    await expect(db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [future, tutorOf(future)])).rejects.toThrow(/lesson_not_started/);
    const past = await lesson(-2);
    await expect(db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [past, f.otherTutorId])).rejects.toThrow(/not_lesson_tutor/);
  });

  it("brak reakcji 24 h po końcu → completed (auto); świeże lekcje zostają", async () => {
    const old = await lesson(-30);
    const fresh = await lesson(-2);
    const { rows } = await db.query<{ n: number }>("select public.auto_complete_lessons() as n");
    expect(rows[0].n).toBeGreaterThanOrEqual(1);
    expect(await status(old)).toMatchObject({ status: "completed", completion_reason: "auto" });
    expect((await status(fresh)).status).toBe("confirmed");
  });
});

describe("spory", () => {
  async function completedLesson(hoursAgo = 2, tutorId?: string) {
    const id = await lesson(-hoursAgo, { tutorId });
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [id, tutorOf(id)]);
    return id;
  }

  it("rodzic zgłasza problem w ciągu 48 h: completed → disputed + wpis w disputes", async () => {
    const id = await completedLesson();
    const { rows } = await db.query<{ open_dispute: string }>(
      "select public.open_dispute($1, $2, 'tutor_no_show', 'Korepetytor się nie pojawił')",
      [id, f.parentId],
    );
    expect(rows[0].open_dispute).toMatch(/^[0-9a-f-]{36}$/);
    expect((await status(id)).status).toBe("disputed");
  });

  it("po 48 h zgłoszenie jest odrzucone; darmowej lekcji nie da się reklamować", async () => {
    const id = await completedLesson(60);
    await expect(db.query("select public.open_dispute($1, $2, 'other', '')", [id, f.parentId])).rejects.toThrow(/dispute_window_closed/);
    const free = await lesson(-2, { price: 0 });
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [free, tutorOf(free)]);
    await expect(db.query("select public.open_dispute($1, $2, 'other', '')", [free, f.parentId])).rejects.toThrow(/free_lesson_not_disputable/);
  });

  async function disputed(tutorId?: string, hoursAgo = 2) {
    const id = await completedLesson(hoursAgo, tutorId);
    const { rows } = await db.query<{ d: string }>("select public.open_dispute($1, $2, 'lesson_quality', 'x') as d", [id, f.parentId]);
    return { lessonId: id, disputeId: rows[0].d };
  }

  it("decyzja admina: pełny zwrot → refunded", async () => {
    const d = await disputed();
    await db.query("select public.resolve_dispute($1, $2, 'refund', 8000, null, 0, 'lekcja nie odbyła się')", [d.disputeId, adminId]);
    expect((await status(d.lessonId)).status).toBe("refunded");
  });

  it("decyzja admina: częściowy zwrot → paid_out z przelewem reszty", async () => {
    const d = await disputed();
    await db.query("select public.resolve_dispute($1, $2, 'partial', 4000, 'tr_test_1', 2800, 'połowa lekcji')", [d.disputeId, adminId]);
    expect((await status(d.lessonId)).status).toBe("paid_out");
    const t = await db.query<{ amount: number; stripe_transfer_id: string }>(
      "select amount, stripe_transfer_id from public.transfers where lesson_id = $1",
      [d.lessonId],
    );
    expect(t.rows[0]).toEqual({ amount: 2800, stripe_transfer_id: "tr_test_1" });
  });

  it("decyzja admina: wypłata w całości → paid_out", async () => {
    const d = await disputed();
    await db.query("select public.resolve_dispute($1, $2, 'payout', 0, 'tr_test_2', 6800, 'zgłoszenie bezzasadne')", [d.disputeId, adminId]);
    expect((await status(d.lessonId)).status).toBe("paid_out");
  });

  it("nieobecność korepetytora: cancelled, licznik; 3. nieobecność = zawieszenie", async () => {
    const tutorId = await createUser(db, { email: "noshow@after.pl", fullName: "Nie Przychodzi", role: "tutor" });
    for (let i = 0; i < 3; i += 1) {
      const d = await disputed(tutorId, 2 + i * 2); // trzy lekcje tego samego korepetytora, bez kolizji
      await db.query("select public.resolve_dispute($1, $2, 'tutor_no_show', 8000, null, 0, 'nie przyszedł')", [d.disputeId, adminId]);
      expect((await status(d.lessonId)).status).toBe("cancelled");
    }
    const t = await db.query<{ no_show_count: number; status: string }>("select no_show_count, status from public.tutors where id = $1", [tutorId]);
    expect(t.rows[0]).toEqual({ no_show_count: 3, status: "suspended" });
  });

  it("tylko admin, obowiązkowa notatka, decyzja raz", async () => {
    const d = await disputed();
    await expect(db.query("select public.resolve_dispute($1, $2, 'refund', 0, null, 0, 'x')", [d.disputeId, f.parentId])).rejects.toThrow(/not_admin/);
    await expect(db.query("select public.resolve_dispute($1, $2, 'refund', 0, null, 0, '  ')", [d.disputeId, adminId])).rejects.toThrow(/note_required/);
    await db.query("select public.resolve_dispute($1, $2, 'refund', 0, null, 0, 'ok')", [d.disputeId, adminId]);
    await expect(db.query("select public.resolve_dispute($1, $2, 'refund', 0, null, 0, 'ok')", [d.disputeId, adminId])).rejects.toThrow(/dispute_not_open/);
  });
});

describe("wypłaty", () => {
  it("payouts_due: tylko po oknie sporu, bez otwartego sporu; ready zależy od konta Stripe", async () => {
    const due = await lesson(-60);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [due, tutorOf(due)]);
    const recent = await lesson(-3);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [recent, tutorOf(recent)]);

    const rows = async () =>
      (await db.query<{ lesson_id: string; ready: boolean }>("select lesson_id, ready from public.payouts_due(500)")).rows;
    const first = await rows();
    expect(first.find((r) => r.lesson_id === due)).toMatchObject({ ready: false }); // brak konta Stripe / charge
    expect(first.some((r) => r.lesson_id === recent)).toBe(false); // okno sporu trwa

    await db.query("update public.tutors set stripe_account_id = 'acct_test', payouts_enabled = true where id = $1", [tutorOf(due)]);
    const p = await db.query<{ id: string }>(
      "insert into public.payments (payer_id, amount, status, stripe_charge_id) values ($1, 8000, 'succeeded', 'ch_due') returning id",
      [f.parentId],
    );
    await db.query("update public.lessons set payment_id = $2 where id = $1", [due, p.rows[0].id]);
    expect((await rows()).find((r) => r.lesson_id === due)).toMatchObject({ ready: true });
  });

  it("record_payout: completed → paid_out z przelewem; powtórka to no-op", async () => {
    const id = await lesson(-60);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [id, tutorOf(id)]);
    await db.query("select public.record_payout($1, 'tr_1', 6800)", [id]);
    await db.query("select public.record_payout($1, 'tr_1', 6800)", [id]);
    expect((await status(id)).status).toBe("paid_out");
    const t = await db.query("select amount from public.transfers where lesson_id = $1", [id]);
    expect(t.rows).toEqual([{ amount: 6800 }]);
  });

  it("darmowa lekcja: paid_out bez przelewu", async () => {
    const id = await lesson(-60, { price: 0 });
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [id, tutorOf(id)]);
    await db.query("select public.record_payout($1, null, 0)", [id]);
    expect((await status(id)).status).toBe("paid_out");
    expect((await db.query("select 1 from public.transfers where lesson_id = $1", [id])).rows).toHaveLength(0);
  });

  it("otwarty spór wstrzymuje wypłatę", async () => {
    const id = await lesson(-3);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [id, tutorOf(id)]);
    await db.query("select public.open_dispute($1, $2, 'other', 'x')", [id, f.parentId]);
    await shift(id, -100);
    const rows = (await db.query<{ lesson_id: string }>("select lesson_id from public.payouts_due(500)")).rows;
    expect(rows.some((r) => r.lesson_id === id)).toBe(false);
  });
});

describe("przeniesienie terminu", () => {
  it("rodzic proponuje, korepetytor akceptuje → lekcja przeniesiona z zachowaniem długości", async () => {
    const id = await lesson(100);
    const newStart = new Date(Date.now() + 300 * 3_600_000).toISOString();
    const { rows } = await db.query<{ r: string }>("select public.request_reschedule($1, $2, $3, 'inny dzień?') as r", [id, f.parentId, newStart]);
    await db.query("select public.decide_reschedule($1, $2, true)", [rows[0].r, tutorOf(id)]);
    const l = await db.query<{ starts_at: Date; ends_at: Date }>("select starts_at, ends_at from public.lessons where id = $1", [id]);
    expect(l.rows[0].starts_at.toISOString()).toBe(newStart);
    expect(l.rows[0].ends_at.getTime() - l.rows[0].starts_at.getTime()).toBe(3_600_000);
  });

  it("jedna oczekująca prośba na lekcję; odrzucenie nic nie zmienia; tylko korepetytor lekcji decyduje", async () => {
    const id = await lesson(100);
    const t = new Date(Date.now() + 400 * 3_600_000).toISOString();
    const { rows } = await db.query<{ r: string }>("select public.request_reschedule($1, $2, $3, null) as r", [id, f.parentId, t]);
    await expect(db.query("select public.request_reschedule($1, $2, $3, null)", [id, f.parentId, t])).rejects.toThrow(/reschedule_one_pending/);
    await expect(db.query("select public.decide_reschedule($1, $2, true)", [rows[0].r, f.otherTutorId])).rejects.toThrow(/not_lesson_tutor/);
    await db.query("select public.decide_reschedule($1, $2, false)", [rows[0].r, tutorOf(id)]);
    const r = await db.query<{ status: string }>("select status from public.lesson_reschedule_requests where id = $1", [rows[0].r]);
    expect(r.rows[0].status).toBe("declined");
  });

  it("akceptacja na zajęty termin jest odrzucona przez constraint", async () => {
    const busy = await lesson(500);
    const busyStart = (await db.query<{ s: Date }>("select starts_at as s from public.lessons where id = $1", [busy])).rows[0].s.toISOString();
    const id = await lesson(100, { tutorId: tutorOf(busy) }); // ten sam korepetytor
    const { rows } = await db.query<{ r: string }>("select public.request_reschedule($1, $2, $3, null) as r", [id, f.parentId, busyStart]);
    const error = await db.query("select public.decide_reschedule($1, $2, true)", [rows[0].r, tutorOf(id)]).catch((e) => e);
    expect(sqlState(error)).toBe("23P01");
  });
});
