import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let calendarId: string;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  const { rows } = await db.query<{ id: string }>(
    "insert into public.tutor_external_calendars (tutor_id, label, url) values ($1, 'Google', 'https://calendar.google.com/calendar/ical/x/private-abc/basic.ics') returning id",
    [f.tutorId],
  );
  calendarId = rows[0].id;
});

const busyOf = async () => {
  const { rows } = await db.query<{ s: { busy: { start: string; end: string }[] } }>(
    "select public.slot_inputs($1, now(), now() + interval '30 days') as s",
    [f.tutorId],
  );
  return rows[0].s.busy;
};

describe("zajętości z kalendarza korepetytora", () => {
  it("synchronizacja zapisuje przedziały, a wolne terminy je omijają", async () => {
    const start = new Date(Date.now() + 3 * 86_400_000);
    start.setUTCHours(15, 0, 0, 0);
    const end = new Date(start.getTime() + 2 * 3_600_000);
    const { rows } = await db.query<{ n: number }>("select public.replace_external_busy($1, $2::jsonb) as n", [
      calendarId,
      JSON.stringify([{ s: start.toISOString(), e: end.toISOString() }, { s: end.toISOString(), e: start.toISOString() }]),
    ]);
    expect(rows[0].n).toBe(1); // odwrócony przedział odrzucony
    const busy = await busyOf();
    expect(busy.some((b) => Date.parse(b.start) === start.getTime() && Date.parse(b.end) === end.getTime())).toBe(true);
    const cal = await db.query<{ busy_count: number; last_error: string | null }>("select busy_count, last_error from public.tutor_external_calendars where id = $1", [calendarId]);
    expect(cal.rows[0]).toEqual({ busy_count: 1, last_error: null });
  });

  it("błąd pobierania zostawia ostatnie znane zajętości i zapisuje komunikat", async () => {
    await db.query("select public.replace_external_busy($1, null, 'HTTP 404')", [calendarId]);
    const cal = await db.query<{ busy_count: number; last_error: string }>("select busy_count, last_error from public.tutor_external_calendars where id = $1", [calendarId]);
    expect(cal.rows[0]).toEqual({ busy_count: 1, last_error: "HTTP 404" });
    expect((await busyOf()).length).toBeGreaterThan(0);
  });

  it("adres kalendarza i zajętości widzi tylko właściciel; zapis tylko serwer", async () => {
    const seen = (user: string) =>
      as(db, "authenticated", user, async (tx) => ({
        cals: (await tx.query("select url from public.tutor_external_calendars")).rows.length,
        busy: (await tx.query("select id from public.external_busy")).rows.length,
      }));
    expect(await seen(f.tutorId)).toEqual({ cals: 1, busy: 1 });
    expect(await seen(f.otherTutorId)).toEqual({ cals: 0, busy: 0 });
    await expect(
      as(db, "authenticated", f.tutorId, (tx) =>
        tx.query("insert into public.tutor_external_calendars (tutor_id, url) values ($1, 'https://example.com/a.ics')", [f.tutorId]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("tylko adresy https", async () => {
    await expect(
      db.query("insert into public.tutor_external_calendars (tutor_id, url) values ($1, 'http://example.com/a.ics')", [f.tutorId]),
    ).rejects.toThrow(/check/);
  });
});

describe("link kalendarza dla rodzica", () => {
  it("każdy profil ma własny, unikalny token; widzi go tylko właściciel", async () => {
    const { rows } = await db.query<{ n: number; d: number }>("select count(*)::int as n, count(distinct ical_token)::int as d from public.profiles");
    expect(rows[0].n).toBe(rows[0].d);
    const other = await as(db, "authenticated", f.tutorId, async (tx) =>
      (await tx.query("select ical_token from public.profiles where id = $1", [f.parentId])).rows.length,
    );
    expect(other).toBe(0);
  });
});
