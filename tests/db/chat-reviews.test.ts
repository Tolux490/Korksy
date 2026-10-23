import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let offeringId: string;
let n = 0;

const HOUR = 3_600_000;

/** Opłacona lekcja (hold → płatność) u korepetytora z fixture, `hours` od teraz. */
async function paidLesson(hours: number, student = f.childId, payer = f.parentId) {
  n += 1;
  const start = new Date(Date.now() + 500 * HOUR + n * 3 * HOUR).toISOString();
  const { rows } = await db.query<{ booking_id: string; lesson_id: string }>(
    `select * from public.create_booking_hold($1, $2, $3, 'single', $4, 60::smallint, 'online', null, null, 8000, 1200, 6800, 35)`,
    [payer, student, offeringId, start],
  );
  const { booking_id: bookingId, lesson_id: lessonId } = rows[0];
  await db.query("select * from public.confirm_booking_payment($1, $2, $3, $4, 'card', 8000)", [
    bookingId,
    `cs_${bookingId}`,
    `pi_${bookingId}`,
    `ch_${bookingId}`,
  ]);
  // przesunięcie w czasie (np. lekcja w przeszłości)
  await db.query(
    "update public.lessons set starts_at = now() + make_interval(mins => $2), ends_at = now() + make_interval(mins => $2 + 60) where id = $1",
    [lessonId, Math.round(hours * 60)],
  );
  return { bookingId, lessonId };
}

const notifications = async (userId: string, type: string) =>
  (await db.query<{ payload: Record<string, unknown> }>("select payload from public.notifications where user_id = $1 and type = $2", [userId, type])).rows.map(
    (r) => r.payload,
  );

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60) values ($1, 1, '{liceum}', '{online}', 8000) returning id`,
    [f.tutorId],
  );
  offeringId = rows[0].id;
});

describe("czat: kontakt ukryty do pierwszej opłaconej lekcji", () => {
  it("rozmowa bez opłaconej lekcji: contact_unlocked = false; po płatności: true", async () => {
    const { rows } = await db.query<{ id: string }>("select public.get_or_create_conversation($1, $2) as id", [f.tutorId, f.otherParentId]);
    const conv = rows[0].id;
    const unlocked = async () =>
      (await db.query<{ contact_unlocked: boolean }>("select contact_unlocked from public.conversations where id = $1", [conv])).rows[0]
        .contact_unlocked;
    expect(await unlocked()).toBe(false);
    await paidLesson(48, f.otherChildId, f.otherParentId);
    expect(await unlocked()).toBe(true);
  });

  it("rozmowa zakładana po płatności od razu odblokowana; ponowne wywołanie zwraca tę samą", async () => {
    await paidLesson(52);
    const a = (await db.query<{ id: string }>("select public.get_or_create_conversation($1, $2) as id", [f.tutorId, f.parentId])).rows[0].id;
    const b = (await db.query<{ id: string }>("select public.get_or_create_conversation($1, $2) as id", [f.tutorId, f.parentId])).rows[0].id;
    expect(a).toBe(b);
    const c = await db.query<{ contact_unlocked: boolean }>("select contact_unlocked from public.conversations where id = $1", [a]);
    expect(c.rows[0].contact_unlocked).toBe(true);
  });

  it("wiadomości: tylko uczestnicy piszą i czytają; zgłoszenie tylko cudzej wiadomości", async () => {
    const conv = (await db.query<{ id: string }>("select public.get_or_create_conversation($1, $2) as id", [f.tutorId, f.parentId])).rows[0].id;
    const msg = (await db.query<{ id: string }>("select public.post_message($1, $2, 'Dzień dobry', false) as id", [conv, f.parentId])).rows[0].id;
    await expect(db.query("select public.post_message($1, $2, 'x', false)", [conv, f.otherParentId])).rejects.toThrow(/not_participant/);

    const seen = async (user: string) =>
      as(db, "authenticated", user, async (tx) => (await tx.query("select id from public.messages where conversation_id = $1", [conv])).rows.length);
    expect(await seen(f.parentId)).toBe(1);
    expect(await seen(f.tutorId)).toBe(1);
    expect(await seen(f.otherParentId)).toBe(0);

    // klient nie może pisać bezpośrednio (maskowanie robi serwer)
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("insert into public.messages (conversation_id, sender_id, body) values ($1, $2, '600700800')", [conv, f.parentId]),
      ),
    ).rejects.toThrow(/permission denied/);

    await expect(db.query("select public.report_message($1, $2)", [msg, f.parentId])).rejects.toThrow(/not_reportable/);
    await db.query("select public.report_message($1, $2)", [msg, f.tutorId]);
    const r = await db.query<{ reported_by: string }>("select reported_by from public.messages where id = $1", [msg]);
    expect(r.rows[0].reported_by).toBe(f.tutorId);
  });
});

describe("opinie", () => {
  it("po odbytej, opłaconej lekcji: zapis, średnia i liczba u korepetytora; raz na lekcję", async () => {
    const { lessonId } = await paidLesson(-5);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [lessonId, f.tutorId]);
    await db.query("select public.submit_review($1, $2, 5::smallint, 'Świetna lekcja!')", [lessonId, f.parentId]);
    const second = await paidLesson(-10);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [second.lessonId, f.tutorId]);
    await db.query("select public.submit_review($1, $2, 4::smallint, null)", [second.lessonId, f.parentId]);

    const t = await db.query<{ rating_avg: string; rating_count: number }>("select rating_avg, rating_count from public.tutors where id = $1", [f.tutorId]);
    expect(Number(t.rows[0].rating_avg)).toBe(4.5);
    expect(t.rows[0].rating_count).toBe(2);
    await expect(db.query("select public.submit_review($1, $2, 3::smallint, null)", [lessonId, f.parentId])).rejects.toThrow(/reviews_lesson_id_key/);

    // ukryta przez admina opinia nie liczy się do średniej
    await db.query("update public.reviews set is_hidden = true where lesson_id = $1", [second.lessonId]);
    const t2 = await db.query<{ rating_avg: string; rating_count: number }>("select rating_avg, rating_count from public.tutors where id = $1", [f.tutorId]);
    expect({ avg: Number(t2.rows[0].rating_avg), n: t2.rows[0].rating_count }).toEqual({ avg: 5, n: 1 });
  });

  it("odmowy: przyszła lekcja, późne odwołanie, obcy rodzic, dane kontaktowe w treści", async () => {
    const future = await paidLesson(34);
    await expect(db.query("select public.submit_review($1, $2, 5::smallint, null)", [future.lessonId, f.parentId])).rejects.toThrow(/lesson_not_reviewable/);
    const late = await paidLesson(3);
    await db.query("select public.cancel_lesson($1, $2, 'student', 'late_cancel')", [late.lessonId, f.parentId]);
    await expect(db.query("select public.submit_review($1, $2, 5::smallint, null)", [late.lessonId, f.parentId])).rejects.toThrow(/lesson_not_reviewable/);
    const done = await paidLesson(-15);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [done.lessonId, f.tutorId]);
    await expect(db.query("select public.submit_review($1, $2, 5::smallint, null)", [done.lessonId, f.otherParentId])).rejects.toThrow(/not_lesson_payer/);
    await expect(db.query("select public.submit_review($1, $2, 5::smallint, 'pisz 600 700 800')", [done.lessonId, f.parentId])).rejects.toThrow(/reviews_text_no_contact/);
  });
});

describe("powiadomienia", () => {
  it("opłacona rezerwacja → rodzic i korepetytor; odwołanie → druga strona", async () => {
    const before = (await notifications(f.tutorId, "booking_confirmed_tutor")).length;
    const { lessonId } = await paidLesson(72);
    expect((await notifications(f.tutorId, "booking_confirmed_tutor")).length).toBe(before + 1);
    expect((await notifications(f.parentId, "booking_confirmed")).some((p) => p.lesson_id === lessonId)).toBe(true);

    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [lessonId, f.parentId]);
    expect((await notifications(f.tutorId, "lesson_cancelled")).some((p) => p.lesson_id === lessonId)).toBe(true);
  });

  it("zadania czasowe: przypomnienie 24 h, prośba o opinię; bez duplikatów przy kolejnym uruchomieniu", async () => {
    const soon = await paidLesson(10);
    const past = await paidLesson(-4);
    await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [past.lessonId, f.tutorId]);
    await db.query("select public.enqueue_time_based_notifications()");
    const again = (await db.query<{ n: number }>("select public.enqueue_time_based_notifications() as n")).rows[0].n;
    expect(again).toBe(0);

    const reminders = (await notifications(f.parentId, "lesson_reminder")).filter((p) => p.lesson_id === soon.lessonId);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].hours).toBe(24);
    expect((await notifications(f.tutorId, "lesson_reminder")).some((p) => p.lesson_id === soon.lessonId)).toBe(true);
  });

  it("nieprzeczytana wiadomość po 10 min → powiadomienie odbiorcy", async () => {
    const conv = (await db.query<{ id: string }>("select public.get_or_create_conversation($1, $2) as id", [f.tutorId, f.parentId])).rows[0].id;
    await db.query("select public.post_message($1, $2, 'Pytanie o zadanie', false)", [conv, f.parentId]);
    await db.query("update public.messages set created_at = now() - interval '15 minutes' where conversation_id = $1", [conv]);
    await db.query("select public.enqueue_time_based_notifications()");
    expect((await notifications(f.tutorId, "new_message")).some((p) => p.conversation_id === conv)).toBe(true);
  });

  it("kolejka do wysyłki i oznaczanie wysłanych", async () => {
    const due = (await db.query<{ id: string }>("select * from public.notifications_due(500)")).rows;
    expect(due.length).toBeGreaterThan(0);
    await db.query("select public.mark_notification_sent($1, 'log')", [due[0].id]);
    const after = (await db.query<{ id: string }>("select * from public.notifications_due(500)")).rows;
    expect(after.some((r) => r.id === due[0].id)).toBe(false);
  });
});

describe("ranking", () => {
  it("rank_score z wag w settings; kompletny profil i opinie podnoszą wynik", async () => {
    const newcomer = await createUser(db, { email: "rank@t.pl", fullName: "Nowy Ranking", role: "tutor" });
    await db.query("update public.tutors set status = 'active', created_at = now() - interval '60 days' where id = $1", [newcomer]);
    await db.query("select public.recompute_rank_scores()");
    const score = async (id: string) =>
      Number((await db.query<{ rank_score: number }>("select rank_score from public.tutors where id = $1", [id])).rows[0].rank_score);
    const bare = await score(newcomer);
    await db.query("update public.tutors set bio = repeat('Uczę matematyki. ', 12), education = 'UW', experience = '5 lat' where id = $1", [newcomer]);
    await db.query("select public.recompute_rank_scores()");
    expect(await score(newcomer)).toBeGreaterThan(bare);
    expect(await score(f.tutorId)).toBeGreaterThan(await score(newcomer)); // opinie 5★ i lekcje
  });
});
