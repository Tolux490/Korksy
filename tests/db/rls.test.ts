import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, insertLesson, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let childLessonId: string;
let siblingLessonId: string;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  childLessonId = await insertLesson(db, f, { start: "2030-02-01T15:00:00Z", end: "2030-02-01T16:00:00Z" });
  siblingLessonId = await insertLesson(db, f, {
    start: "2030-02-02T15:00:00Z",
    end: "2030-02-02T16:00:00Z",
    studentId: f.siblingId,
  });
  await db.query(
    "insert into public.lesson_notes (lesson_id, topic, homework) values ($1, 'Funkcje', 'zad. 1-5')",
    [childLessonId],
  );
  await db.query(
    "insert into public.lesson_private_notes (lesson_id, tutor_id, body) values ($1, $2, 'rodzic płaci późno')",
    [childLessonId, f.tutorId],
  );
});

const ids = <T extends { id: string }>(rows: T[]) => rows.map((r) => r.id).sort();

describe("anonim", () => {
  it("widzi tylko aktywnych korepetytorów, i to przez widok publiczny", async () => {
    const rows = await as(db, "anon", null, async (tx) =>
      (await tx.query<{ id: string }>("select id from public.public_tutors")).rows,
    );
    expect(ids(rows)).toEqual([f.tutorId]);
  });

  it("nie widzi adresu ani danych Stripe w widoku publicznym", async () => {
    const cols = await as(db, "anon", null, async (tx) =>
      (await tx.query("select * from public.public_tutors limit 1")).fields.map((c) => c.name),
    );
    expect(cols).not.toContain("address");
    expect(cols).not.toContain("stripe_account_id");
    expect(cols).not.toContain("lat");
  });

  it("nie ma dostępu do tabel prywatnych", async () => {
    for (const table of ["tutors", "profiles", "students", "lessons", "payments"]) {
      await expect(
        as(db, "anon", null, (tx) => tx.query(`select 1 from public.${table}`)),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it("czyta przedmioty i ustawienia", async () => {
    const n = await as(db, "anon", null, async (tx) =>
      (await tx.query<{ n: number }>("select count(*)::int as n from public.subjects")).rows[0].n,
    );
    expect(n).toBe(11);
  });
});

describe("rodzic", () => {
  it("widzi tylko swoje dzieci", async () => {
    const rows = await as(db, "authenticated", f.parentId, async (tx) =>
      (await tx.query<{ id: string }>("select id from public.students")).rows,
    );
    expect(ids(rows)).toEqual([f.childId, f.siblingId].sort());
  });

  it("dodaje dziecko tylko do własnego konta", async () => {
    await as(db, "authenticated", f.parentId, (tx) =>
      tx.query("insert into public.students (parent_id, first_name, level) values ($1, 'Zosia', 'kl_1_3')", [
        f.parentId,
      ]),
    );
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("insert into public.students (parent_id, first_name, level) values ($1, 'Obce', 'kl_1_3')", [
          f.otherParentId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("widzi lekcje i notatki swoich dzieci, ale nie prywatne notatki korepetytora", async () => {
    const result = await as(db, "authenticated", f.parentId, async (tx) => ({
      lessons: (await tx.query<{ id: string }>("select id from public.lessons")).rows,
      notes: (await tx.query("select * from public.lesson_notes")).rows.length,
      privateNotes: (await tx.query("select * from public.lesson_private_notes")).rows.length,
    }));
    expect(ids(result.lessons)).toEqual([childLessonId, siblingLessonId].sort());
    expect(result.notes).toBe(1);
    expect(result.privateNotes).toBe(0);
  });

  it("inny rodzic nie widzi cudzych lekcji ani dzieci", async () => {
    const result = await as(db, "authenticated", f.otherParentId, async (tx) => ({
      lessons: (await tx.query("select id from public.lessons")).rows.length,
      students: (await tx.query<{ id: string }>("select id from public.students")).rows,
    }));
    expect(result.lessons).toBe(0);
    expect(ids(result.students)).toEqual([f.otherChildId]);
  });

  it("nie może tworzyć ani zmieniać lekcji i płatności", async () => {
    await expect(
      as(db, "authenticated", f.parentId, (tx) => insertLesson(tx, f, { start: "2030-03-01T10:00:00Z", end: "2030-03-01T11:00:00Z" })),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("update public.lessons set price = 1 where id = $1", [childLessonId]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("nie może zmienić sobie roli", async () => {
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("update public.profiles set role = 'admin' where id = $1", [f.parentId]),
      ),
    ).rejects.toThrow(/permission denied/);
    const updated = await as(db, "authenticated", f.parentId, async (tx) =>
      (await tx.query("update public.profiles set city = 'Kraków' where id = $1", [f.parentId])).affectedRows,
    );
    expect(updated).toBe(1);
  });
});

describe("konto podglądu dziecka", () => {
  it("widzi tylko własne lekcje, nie rodzeństwa", async () => {
    const rows = await as(db, "authenticated", f.minorUserId, async (tx) =>
      (await tx.query<{ id: string }>("select id from public.lessons")).rows,
    );
    expect(ids(rows)).toEqual([childLessonId]);
  });

  it("nie może dodawać uczniów", async () => {
    await expect(
      as(db, "authenticated", f.minorUserId, (tx) =>
        tx.query("insert into public.students (parent_id, first_name, level) values ($1, 'X', 'kl_1_3')", [
          f.minorUserId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("korepetytor", () => {
  it("widzi swoje lekcje, swoich uczniów i swoje prywatne notatki", async () => {
    const result = await as(db, "authenticated", f.tutorId, async (tx) => ({
      lessons: (await tx.query("select id from public.lessons")).rows.length,
      students: (await tx.query<{ id: string }>("select id from public.students")).rows,
      privateNotes: (await tx.query("select * from public.lesson_private_notes")).rows.length,
    }));
    expect(result.lessons).toBe(2);
    expect(ids(result.students)).toEqual([f.childId, f.siblingId].sort());
    expect(result.privateNotes).toBe(1);
  });

  it("inny korepetytor nie widzi cudzych lekcji ani uczniów", async () => {
    const result = await as(db, "authenticated", f.otherTutorId, async (tx) => ({
      lessons: (await tx.query("select id from public.lessons")).rows.length,
      students: (await tx.query("select id from public.students")).rows.length,
    }));
    expect(result).toEqual({ lessons: 0, students: 0 });
  });

  it("edytuje bio, ale nie status, plan ani dane wypłat", async () => {
    const updated = await as(db, "authenticated", f.tutorId, async (tx) =>
      (await tx.query("update public.tutors set bio = 'Uczę matmy' where id = $1", [f.tutorId])).affectedRows,
    );
    expect(updated).toBe(1);
    for (const assignment of ["status = 'active'", "plan = 'pro'", "payouts_enabled = true", "is_verified = true"]) {
      await expect(
        as(db, "authenticated", f.otherTutorId, (tx) =>
          tx.query(`update public.tutors set ${assignment} where id = $1`, [f.otherTutorId]),
        ),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it("zarządza tylko własnym cennikiem i grafikiem", async () => {
    await as(db, "authenticated", f.tutorId, (tx) =>
      tx.query(
        `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60)
         values ($1, 1, '{liceum}', '{online}', 8000)`,
        [f.tutorId],
      ),
    );
    await expect(
      as(db, "authenticated", f.tutorId, (tx) =>
        tx.query(
          "insert into public.availability_rules (tutor_id, weekday, start_time, end_time) values ($1, 2, '16:00', '20:00')",
          [f.otherTutorId],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("nie może dopisać sobie ucznia jako własnego (0% prowizji)", async () => {
    await expect(
      as(db, "authenticated", f.otherTutorId, (tx) =>
        tx.query("insert into public.tutor_students (tutor_id, student_id, source) values ($1, $2, 'own')", [
          f.otherTutorId,
          f.otherChildId,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("widzi cennik aktywnego korepetytora publicznie, a nieaktywnego nie", async () => {
    await db.query(
      `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60)
       values ($1, 2, '{liceum}', '{online}', 9000), ($2, 2, '{liceum}', '{online}', 9000)`,
      [f.tutorId, f.otherTutorId],
    );
    const rows = await as(db, "anon", null, async (tx) =>
      (await tx.query<{ tutor_id: string }>("select tutor_id from public.tutor_offerings")).rows,
    );
    expect(rows.map((r) => r.tutor_id)).toEqual([f.tutorId]);
  });
});
