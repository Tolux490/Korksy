import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let adminId: string;
let offeringId: string;
let n = 0;

const HOUR = 3_600_000;

async function paidLesson(hours: number, type: "single" | "trial" = "single", student = f.childId, payer = f.parentId) {
  n += 1;
  const start = new Date(Date.now() + 700 * HOUR + n * 3 * HOUR).toISOString();
  const { rows } = await db.query<{ booking_id: string; lesson_id: string }>(
    `select * from public.create_booking_hold($1, $2, $3, $4, $5, 60::smallint, 'online', null, null, 8000, 1200, 6800, 35)`,
    [payer, student, offeringId, type, start],
  );
  const { booking_id: bookingId, lesson_id: lessonId } = rows[0];
  await db.query("select * from public.confirm_booking_payment($1, $2, $3, $4, 'card', 8000)", [
    bookingId,
    `cs_${bookingId}`,
    `pi_${bookingId}`,
    `ch_${bookingId}`,
  ]);
  await db.query(
    "update public.lessons set starts_at = now() + make_interval(mins => $2), ends_at = now() + make_interval(mins => $2 + 60) where id = $1",
    [lessonId, Math.round(hours * 60)],
  );
  return { bookingId, lessonId };
}

const status = async (lessonId: string) =>
  (await db.query<{ status: string }>("select status from public.lessons where id = $1", [lessonId])).rows[0].status;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  adminId = await createUser(db, { email: "admin@test.pl", fullName: "Admin", appRole: "admin" });
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60) values ($1, 1, '{liceum}', '{online}', 8000) returning id`,
    [f.tutorId],
  );
  offeringId = rows[0].id;
});

describe("ręczna zmiana statusu lekcji", () => {
  it("wymaga admina i komentarza; zapisuje zdarzenie lekcji i log audytu", async () => {
    const { lessonId } = await paidLesson(30);
    await expect(db.query("select public.admin_set_lesson_status($1, 'cancelled', $2, 'x')", [lessonId, f.parentId])).rejects.toThrow(/not_admin/);
    await expect(db.query("select public.admin_set_lesson_status($1, 'cancelled', $2, '  ')", [lessonId, adminId])).rejects.toThrow(/comment_required/);
    await expect(db.query("select public.admin_set_lesson_status($1, 'held', $2, 'x')", [lessonId, adminId])).rejects.toThrow(/status_not_settable/);

    // przejście spoza macierzy (confirmed → paid_out) — tylko ręcznie, z komentarzem
    await db.query("select public.admin_set_lesson_status($1, 'paid_out', $2, 'Rozliczone poza systemem')", [lessonId, adminId]);
    expect(await status(lessonId)).toBe("paid_out");

    const ev = await db.query<{ reason: string; actor_id: string }>(
      "select reason, actor_id from public.lesson_events where lesson_id = $1 and to_status = 'paid_out'",
      [lessonId],
    );
    expect(ev.rows[0]).toEqual({ reason: "admin: Rozliczone poza systemem", actor_id: adminId });
    const log = await db.query<{ action: string; details: { from: string; to: string } }>(
      "select action, details from public.admin_audit_log where target_id = $1",
      [lessonId],
    );
    expect(log.rows[0]).toEqual({ action: "lesson_status", details: { from: "confirmed", to: "paid_out" } });
  });

  it("log audytu czyta tylko admin", async () => {
    const count = (user: string) =>
      as(db, "authenticated", user, async (tx) => (await tx.query("select id from public.admin_audit_log")).rows.length);
    expect(await count(adminId)).toBeGreaterThan(0);
    expect(await count(f.tutorId)).toBe(0);
    await expect(
      as(db, "authenticated", adminId, (tx) => tx.query("insert into public.admin_audit_log (action, target_type) values ('x', 'y')")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("weryfikacja (znaczek Zweryfikowany)", () => {
  it("zgłoszenie tylko z własnego folderu; akceptacja nadaje znaczek i powiadamia", async () => {
    await expect(db.query("select public.submit_verification($1, $2)", [f.tutorId, `${f.otherTutorId}/dok.pdf`])).rejects.toThrow(
      /invalid_document_path/,
    );
    await db.query("select public.submit_verification($1, $2)", [f.tutorId, `${f.tutorId}/dok.pdf`]);
    const v = await db.query<{ status: string }>("select status from public.verifications where tutor_id = $1", [f.tutorId]);
    expect(v.rows[0].status).toBe("submitted");

    await expect(db.query("select public.decide_verification($1, $2, 'rejected', null)", [f.tutorId, adminId])).rejects.toThrow(/note_required/);
    await expect(db.query("select public.decide_verification($1, $2, 'approved', null)", [f.tutorId, f.parentId])).rejects.toThrow(/not_admin/);
    await db.query("select public.decide_verification($1, $2, 'approved', null)", [f.tutorId, adminId]);

    const t = await db.query<{ is_verified: boolean }>("select is_verified from public.tutors where id = $1", [f.tutorId]);
    expect(t.rows[0].is_verified).toBe(true);
    const notif = await db.query<{ payload: { decision: string } }>(
      "select payload from public.notifications where user_id = $1 and type = 'verification_decision'",
      [f.tutorId],
    );
    expect(notif.rows[0].payload.decision).toBe("approved");
  });

  it("prośba o poprawkę zdejmuje znaczek; korepetytor widzi powód, inni nie widzą nic", async () => {
    await db.query("select public.decide_verification($1, $2, 'needs_changes', 'Nieczytelny skan')", [f.tutorId, adminId]);
    const own = await as(db, "authenticated", f.tutorId, async (tx) =>
      (await tx.query<{ status: string; review_note: string }>("select status, review_note from public.verifications")).rows,
    );
    expect(own).toEqual([{ status: "needs_changes", review_note: "Nieczytelny skan" }]);
    const other = await as(db, "authenticated", f.parentId, async (tx) => (await tx.query("select 1 from public.verifications")).rows);
    expect(other).toHaveLength(0);
    const t = await db.query<{ is_verified: boolean }>("select is_verified from public.tutors where id = $1", [f.tutorId]);
    expect(t.rows[0].is_verified).toBe(false);
  });

  it("dokumenty: prywatny bucket, wgrywa tylko korepetytor do swojego folderu", async () => {
    const bucket = await db.query<{ public: boolean }>("select public from storage.buckets where id = 'verification-docs'");
    expect(bucket.rows[0].public).toBe(false);
    await as(db, "authenticated", f.tutorId, (tx) =>
      tx.query("insert into storage.objects (bucket_id, name, owner) values ('verification-docs', $1, $2)", [`${f.tutorId}/a.pdf`, f.tutorId]),
    );
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("insert into storage.objects (bucket_id, name, owner) values ('verification-docs', $1, $2)", [`${f.parentId}/a.pdf`, f.parentId]),
      ),
    ).rejects.toThrow(/row-level security/);
    const seenByOther = await as(db, "authenticated", f.otherTutorId, async (tx) =>
      (await tx.query("select 1 from storage.objects where bucket_id = 'verification-docs'")).rows,
    );
    expect(seenByOther).toHaveLength(0);
  });
});

describe("moderacja opinii", () => {
  it("zgłoszenie cudzej opinii; autor nie zgłasza swojej", async () => {
    const { lessonId } = await paidLesson(-5);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [lessonId, f.tutorId]);
    await db.query("select public.submit_review($1, $2, 1::smallint, 'Słabo')", [lessonId, f.parentId]);
    const id = (await db.query<{ id: string }>("select id from public.reviews where lesson_id = $1", [lessonId])).rows[0].id;
    await expect(db.query("select public.report_review($1, $2)", [id, f.parentId])).rejects.toThrow(/review_not_reportable/);
    await db.query("select public.report_review($1, $2)", [id, f.tutorId]);
    const r = await db.query<{ reported_by: string }>("select reported_by from public.reviews where id = $1", [id]);
    expect(r.rows[0].reported_by).toBe(f.tutorId);
  });
});

describe("statystyki", () => {
  it("GMV, prowizja minus szacunkowy koszt Stripe, odwołania, konwersja próbnej", async () => {
    const from = new Date(Date.now() - 24 * HOUR).toISOString();
    const to = new Date(Date.now() + 2000 * HOUR).toISOString();
    const before = (await db.query<{ s: Record<string, number> }>("select public.admin_stats($1, $2) as s", [from, to])).rows[0].s;

    const trial = await paidLesson(-3, "trial", f.otherChildId, f.otherParentId);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [trial.lessonId, f.tutorId]);
    await paidLesson(40, "single", f.otherChildId, f.otherParentId);
    const cancelled = await paidLesson(80);
    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [cancelled.lessonId, f.parentId]);

    const s = (await db.query<{ s: Record<string, number> }>("select public.admin_stats($1, $2) as s", [from, to])).rows[0].s;
    expect(s.paid - before.paid).toBe(3 * 8000);
    expect(s.payments - before.payments).toBe(3);
    // koszt Stripe: 1,5% z 80 zł = 1,20 zł + 1 zł stałe = 2,20 zł na płatność
    expect(s.stripe_cost_estimate - before.stripe_cost_estimate).toBe(3 * 220);
    expect(s.platform_revenue).toBe(s.platform_fee - s.stripe_cost_estimate);
    // prowizja z wpłat okresu: odbyta próbna + przyszła lekcja; odwołana się nie liczy
    expect(s.fee_earned - before.fee_earned).toBe(1200);
    expect(s.fee_upcoming - before.fee_upcoming).toBe(1200);
    expect(s.cancelled - before.cancelled).toBe(1);
    expect(s.trial_pairs - before.trial_pairs).toBe(1);
    expect(s.trial_converted - before.trial_converted).toBe(1);
  });
});

describe("harmonogram aplikacji (pg_cron + pg_net)", () => {
  it("waliduje wejście i odmawia bez rozszerzeń (w testach ich nie ma)", async () => {
    await expect(db.query("select public.configure_app_cron('ftp://x', 'a-very-long-secret-123')")).rejects.toThrow(/invalid_url/);
    await expect(db.query("select public.configure_app_cron('https://x.vercel.app', 'short')")).rejects.toThrow(/secret_too_short/);
    await expect(db.query("select public.configure_app_cron('https://x.vercel.app', 'a-very-long-secret-123')")).rejects.toThrow(
      /pg_cron, pg_net and vault required/,
    );
  });
});

describe("podgląd harmonogramu", () => {
  it("bez pg_cron / pg_net zwraca puste listy (bez błędu)", async () => {
    expect((await db.query("select * from public.app_cron_status()")).rows).toEqual([]);
    expect((await db.query("select * from public.app_cron_http_recent(5)")).rows).toEqual([]);
  });
});

describe("numery do obsługi (L-, P-, S-, Z-, W-)", () => {
  it("każda lekcja i płatność ma własny, rosnący numer od 1001; lekcja wskazuje swoją płatność", async () => {
    const { lessonId } = await paidLesson(50);
    const { rows } = await db.query<{ ln: string; pn: string }>(
      "select l.number::text as ln, p.number::text as pn from public.lessons l join public.payments p on p.id = l.payment_id where l.id = $1",
      [lessonId],
    );
    expect(Number(rows[0].ln)).toBeGreaterThanOrEqual(1001);
    expect(Number(rows[0].pn)).toBeGreaterThanOrEqual(1001);
    const dup = await db.query<{ n: number }>("select count(*)::int as n from (select number from public.lessons group by number having count(*) > 1) d");
    expect(dup.rows[0].n).toBe(0);
    await expect(db.query("update public.payments set number = 1 where id = (select payment_id from public.lessons where id = $1)", [lessonId])).rejects.toThrow();
  });
});
