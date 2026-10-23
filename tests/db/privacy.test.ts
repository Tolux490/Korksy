import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, type Fixture, insertLesson, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

const day = (offset: number, hour: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

describe("limity prób", () => {
  it("liczy próby w oknie i odmawia po przekroczeniu", async () => {
    const hit = async () => (await db.query<{ ok: boolean }>("select public.hit_rate_limit('login:test', 3, 900) as ok")).rows[0].ok;
    expect([await hit(), await hit(), await hit(), await hit()]).toEqual([true, true, true, false]);
    // inny klucz ma własny licznik
    expect((await db.query<{ ok: boolean }>("select public.hit_rate_limit('login:inny', 3, 900) as ok")).rows[0].ok).toBe(true);
  });

  it("tabela i funkcja niedostępne dla klienta", async () => {
    await expect(as(db, "authenticated", f.parentId, (tx) => tx.query("select * from public.rate_limits"))).rejects.toSatisfy(
      (e) => sqlState(e) === "42501",
    );
    await expect(
      as(db, "authenticated", f.parentId, (tx) => tx.query("select public.hit_rate_limit('x', 1, 60)")),
    ).rejects.toSatisfy((e) => sqlState(e) === "42501");
  });
});

describe("usunięcie konta", () => {
  it("nadchodząca lekcja blokuje usunięcie u obu stron", async () => {
    const lessonId = await insertLesson(db, f, { start: day(3, 15), end: day(3, 16) });
    const blockers = async (id: string) =>
      (await db.query<{ b: string[] }>("select public.account_deletion_blockers($1) as b", [id])).rows[0].b;
    expect(await blockers(f.parentId)).toContain("upcoming_lessons");
    expect(await blockers(f.tutorId)).toContain("upcoming_lessons");
    expect(await blockers(f.otherParentId)).toEqual([]);
    await expect(db.query("select public.request_account_deletion($1)", [f.parentId])).rejects.toThrow(/deletion_blocked:upcoming_lessons/);
    await db.query("delete from public.lessons where id = $1", [lessonId]);
  });

  it("prośba blokuje konto i konta dzieci; anonimizacja usuwa dane, zostawia kwoty", async () => {
    // przeszła lekcja z notatką, wiadomość, opinia
    const past = await insertLesson(db, f, { start: day(-10, 15), end: day(-10, 16) });
    await db.query("select public.transition_lesson($1, 'completed', null, null, 'attended')", [past]);
    await db.query("select public.transition_lesson($1, 'paid_out', null)", [past]);
    await db.query("update public.lessons set address = 'ul. Prosta 1' where id = $1", [past]);
    await db.query("insert into public.lesson_notes (lesson_id, topic) values ($1, 'Ułamki')", [past]);
    const { rows: conv } = await db.query<{ id: string }>(
      "insert into public.conversations (tutor_id, parent_id) values ($1, $2) returning id",
      [f.tutorId, f.parentId],
    );
    await db.query("select public.post_message($1, $2, 'Kasia ma kłopot z ułamkami', false)", [conv[0].id, f.parentId]);
    await db.query("update public.profiles set phone = '600100200', city = 'Kraków' where id = $1", [f.parentId]);

    const { rows } = await db.query<{ ids: string[] }>("select public.request_account_deletion($1) as ids", [f.parentId]);
    expect(rows[0].ids.sort()).toEqual([f.parentId, f.minorUserId].sort());

    // przed okresem karencji nic nie jest do anonimizacji
    const due = async () => (await db.query<{ id: string }>("select * from public.accounts_due_for_anonymization() as id")).rows.map((r) => r.id);
    expect(await due()).not.toContain(f.parentId);
    await db.query("update public.profiles set deletion_requested_at = now() - interval '31 days' where id = any($1)", [
      [f.parentId, f.minorUserId],
    ]);
    // konto dziecka idzie razem z rodzicem, nie osobno
    expect(await due()).toEqual([f.parentId]);

    const anon = await db.query<{ ids: string[] }>("select public.anonymize_account($1) as ids", [f.parentId]);
    expect(anon.rows[0].ids.sort()).toEqual([f.parentId, f.minorUserId].sort());

    const profile = await db.query("select full_name, phone, city, deleted_at is not null as gone from public.profiles where id = $1", [f.parentId]);
    expect(profile.rows[0]).toEqual({ full_name: "Usunięte konto", phone: null, city: null, gone: true });
    const kids = await db.query<{ first_name: string }>("select first_name from public.students where parent_id = $1", [f.parentId]);
    expect(kids.rows.every((k) => k.first_name === "Uczeń")).toBe(true);
    const msg = await db.query<{ body: string }>("select body from public.messages where sender_id = $1", [f.parentId]);
    expect(msg.rows.map((m) => m.body)).toEqual(["Wiadomość usunięta."]);
    expect((await db.query("select 1 from public.lesson_notes where lesson_id = $1", [past])).rows).toHaveLength(0);
    const lesson = await db.query("select price, status, address from public.lessons where id = $1", [past]);
    expect(lesson.rows[0]).toEqual({ price: 8000, status: "paid_out", address: null });
    expect(await due()).toEqual([]);
  });

  it("korepetytor: profil publiczny bez danych, slug bez nazwiska", async () => {
    const tutor = await createUser(db, { email: "t9@test.pl", fullName: "Zofia Uczona", role: "tutor" });
    await db.query("update public.tutors set bio = 'Uczę od 10 lat', status = 'active' where id = $1", [tutor]);
    await db.query("select public.request_account_deletion($1)", [tutor]);
    expect((await db.query<{ status: string }>("select status from public.tutors where id = $1", [tutor])).rows[0].status).toBe("suspended");
    await db.query("select public.anonymize_account($1)", [tutor]);
    const row = await db.query<{ display_name: string; slug: string; bio: string | null }>(
      "select display_name, slug, bio from public.tutors where id = $1",
      [tutor],
    );
    expect(row.rows[0].display_name).toBe("Usunięte konto");
    expect(row.rows[0].slug).toMatch(/^usuniete-[a-f0-9]{12}$/);
    expect(row.rows[0].bio).toBeNull();
  });

  it("przywrócenie w okresie karencji przywraca profil korepetytora", async () => {
    const tutor = await createUser(db, { email: "t10@test.pl", fullName: "Piotr Wraca", role: "tutor" });
    await db.query("update public.tutors set status = 'active', terms_accepted_at = now() where id = $1", [tutor]);
    await db.query("select public.request_account_deletion($1)", [tutor]);
    await db.query("select public.cancel_account_deletion($1)", [tutor]);
    expect((await db.query<{ status: string }>("select status from public.tutors where id = $1", [tutor])).rows[0].status).toBe("active");
    expect(
      (await db.query<{ r: string | null }>("select deletion_requested_at as r from public.profiles where id = $1", [tutor])).rows[0].r,
    ).toBeNull();
  });

  it("konta admina nie da się usunąć tą drogą", async () => {
    const admin = await createUser(db, { email: "a@test.pl", fullName: "Admin", appRole: "admin" });
    await expect(db.query("select public.request_account_deletion($1)", [admin])).rejects.toThrow(/admin_account/);
  });
});

describe("załączniki w czacie", () => {
  it("plik musi leżeć w folderze tej rozmowy i istnieć w buckecie", async () => {
    const { rows: conv } = await db.query<{ id: string }>(
      "insert into public.conversations (tutor_id, parent_id) values ($1, $2) returning id",
      [f.otherTutorId, f.otherParentId],
    );
    const id = conv[0].id;
    const post = (attachments: unknown) =>
      db.query("select public.post_message($1, $2, 'Zadanie domowe', false, $3::jsonb) as id", [id, f.otherParentId, JSON.stringify(attachments)]);

    await expect(post([{ path: `${id}/a.pdf`, name: "a.pdf" }])).rejects.toThrow(/invalid_attachments/);
    await db.query("insert into storage.objects (bucket_id, name) values ('chat-attachments', $1), ('chat-attachments', 'inna/b.pdf')", [`${id}/a.pdf`]);
    await expect(post([{ path: "inna/b.pdf", name: "b.pdf" }])).rejects.toThrow(/invalid_attachments/);
    await post([{ path: `${id}/a.pdf`, name: "a.pdf", size: 1200, type: "application/pdf" }]);
    const saved = await db.query<{ attachments: { name: string }[] }>("select attachments from public.messages where conversation_id = $1", [id]);
    expect(saved.rows[0].attachments[0].name).toBe("a.pdf");
  });

  it("bucket jest prywatny i bez polityk dla klienta", async () => {
    const bucket = await db.query<{ public: boolean }>("select public from storage.buckets where id = 'chat-attachments'");
    expect(bucket.rows[0].public).toBe(false);
    const seen = await as(db, "authenticated", f.otherParentId, async (tx) =>
      (await tx.query("select 1 from storage.objects where bucket_id = 'chat-attachments'")).rows.length,
    );
    expect(seen).toBe(0);
  });
});
