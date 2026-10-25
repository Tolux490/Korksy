import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, insertLesson, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

const day = (offset: number, hour: number) => new Date(Date.now() + offset * 86_400_000 + hour * 3_600_000).toISOString();
const urlOf = async (id: string) => (await db.query<{ meeting_url: string | null }>("select meeting_url from public.lessons where id = $1", [id])).rows[0].meeting_url;
const setLink = (link: string | null) => db.query("update public.tutors set meeting_link = $2 where id = $1", [f.tutorId, link]);

describe("własny link korepetytora do lekcji online", () => {
  it("tylko znani dostawcy wideo i tylko https", async () => {
    for (const ok of ["https://zoom.us/j/123456789?pwd=abc", "https://us05web.zoom.us/j/1", "https://meet.google.com/abc-defg-hij", "https://teams.microsoft.com/l/meetup-join/x"]) {
      await setLink(ok);
    }
    for (const bad of ["http://zoom.us/j/1", "https://zoom.us.evil.pl/j/1", "https://example.com/meet", "javascript:alert(1)"]) {
      await expect(setLink(bad)).rejects.toSatisfy((e) => sqlState(e) === "23514");
    }
    await setLink(null);
  });

  it("korepetytor ustawia link sam (grant kolumnowy), inny nie może zmienić jego wiersza", async () => {
    const own = await as(db, "authenticated", f.tutorId, async (tx) => (await tx.query("update public.tutors set meeting_link = 'https://meet.google.com/aaa-bbbb-ccc' where id = $1", [f.tutorId])).affectedRows);
    const other = await as(db, "authenticated", f.otherTutorId, async (tx) => (await tx.query("update public.tutors set meeting_link = 'https://meet.google.com/zzz' where id = $1", [f.tutorId])).affectedRows);
    expect([own, other]).toEqual([1, 0]);
  });

  it("nowa lekcja online dostaje link korepetytora; zmiana i usunięcie linku obejmuje nadchodzące lekcje", async () => {
    await setLink(null);
    const lesson = await insertLesson(db, f, { start: day(2, 0), end: day(2, 1) });
    const past = await insertLesson(db, f, { start: day(-2, 0), end: day(-2, 1) });
    // potwierdzenie płatności nadaje pokój Jitsi
    await db.query("update public.lessons set meeting_url = 'https://meet.jit.si/korki-abc' where id in ($1, $2)", [lesson, past]);
    expect(await urlOf(lesson)).toBe("https://meet.jit.si/korki-abc");

    await setLink("https://zoom.us/j/111");
    expect(await urlOf(lesson)).toBe("https://zoom.us/j/111");
    expect(await urlOf(past)).toBe("https://meet.jit.si/korki-abc");

    const next = await insertLesson(db, f, { start: day(3, 0), end: day(3, 1) });
    await db.query("update public.lessons set meeting_url = 'https://meet.jit.si/korki-def' where id = $1", [next]);
    expect(await urlOf(next)).toBe("https://zoom.us/j/111");

    await setLink(null);
    expect(await urlOf(lesson)).toMatch(/^https:\/\/meet\.jit\.si\/korki-[0-9a-f]{32}$/);
    expect(await urlOf(lesson)).not.toBe(await urlOf(next));
  });
});
