import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, insertLesson, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let lessonId: string;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  lessonId = await insertLesson(db, f, { start: "2026-10-02T14:30:00Z", end: "2026-10-02T15:30:00Z" });
});

/**
 * Zapis notatki jak w src/lib/lesson-notes.ts: wstawienie, potem aktualizacja kolumn treści.
 * (Upsert przez PostgREST wymagałby UPDATE na lesson_id, którego korepetytor celowo nie ma.)
 */
describe("notatka z lekcji", () => {
  it("korepetytor lekcji wstawia i poprawia notatkę", async () => {
    const result = await as(db, "authenticated", f.tutorId, async (tx) => {
      await tx.query("insert into public.lesson_notes (lesson_id, topic) values ($1, 'Ułamki')", [lessonId]);
      const upd = await tx.query("update public.lesson_notes set topic = 'Ułamki dziesiętne', homework = 'str. 12' where lesson_id = $1", [lessonId]);
      const { rows } = await tx.query<{ topic: string; homework: string }>("select topic, homework from public.lesson_notes where lesson_id = $1", [lessonId]);
      return { updated: upd.affectedRows, note: rows[0] };
    });
    expect(result).toEqual({ updated: 1, note: { topic: "Ułamki dziesiętne", homework: "str. 12" } });
  });

  it("inny korepetytor nie zmieni cudzej notatki, a lesson_id jest nienaruszalne", async () => {
    await db.query("insert into public.lesson_notes (lesson_id, topic) values ($1, 'Ułamki') on conflict do nothing", [lessonId]);
    const other = await as(db, "authenticated", f.otherTutorId, (tx) =>
      tx.query("update public.lesson_notes set topic = 'x' where lesson_id = $1", [lessonId]),
    );
    expect(other.affectedRows).toBe(0);
    await expect(
      as(db, "authenticated", f.tutorId, (tx) => tx.query("update public.lesson_notes set lesson_id = lesson_id where lesson_id = $1", [lessonId])),
    ).rejects.toThrow(/permission denied/);
  });
});
