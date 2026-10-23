import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

const invite = (code: string, tutor = f.otherTutorId) => db.query("insert into public.invites (tutor_id, code) values ($1, $2)", [tutor, code]);
const inviteAs = (user: string, code: string) =>
  as(db, "authenticated", user, (tx) => tx.query("insert into public.invites (tutor_id, code) values ($1, $2)", [user, code]));
const accept = (code: string, payer: string, student: string) =>
  db.query<{ tutor_id: string; outcome: string }>("select * from public.accept_invite($1, $2, $3)", [code, payer, student]);
const source = async (tutor: string, student: string) =>
  (await db.query<{ source: string }>("select source from public.tutor_students where tutor_id = $1 and student_id = $2", [tutor, student])).rows[0]
    ?.source;

describe("zaproszenia własnych uczniów", () => {
  it("korepetytor tworzy kod tylko dla siebie; rodzic nie może", async () => {
    await inviteAs(f.otherTutorId, "RLSCHECK01");
    await expect(inviteAs(f.parentId, "ZZZZZZ999")).rejects.toThrow(/row-level security/);
    await invite("ABCDEF123");
  });

  it("nowa para z zaproszenia → source own; kod zużyty dla innych", async () => {
    const { rows } = await accept("ABCDEF123", f.otherParentId, f.otherChildId);
    expect(rows[0]).toEqual({ tutor_id: f.otherTutorId, outcome: "own" });
    expect(await source(f.otherTutorId, f.otherChildId)).toBe("own");
    await expect(accept("ABCDEF123", f.parentId, f.siblingId)).rejects.toThrow(/invite_used/);
  });

  it("para z wyszukiwarki zostaje marketplace (bez obejścia prowizji); kod nie przepada", async () => {
    // fixture: tutorId + childId jako marketplace
    await invite("MARKET0001", f.tutorId);
    const { rows } = await accept("MARKET0001", f.parentId, f.childId);
    expect(rows[0].outcome).toBe("marketplace");
    expect(await source(f.tutorId, f.childId)).toBe("marketplace");
    const inv = await db.query<{ used_at: string | null }>("select used_at from public.invites where code = 'MARKET0001'");
    expect(inv.rows[0].used_at).toBeNull();
  });

  it("odmowy: cudze dziecko, nieznany kod", async () => {
    await invite("OTHER00001");
    await expect(accept("OTHER00001", f.parentId, f.otherChildId)).rejects.toThrow(/not_payer_of_student/);
    await expect(accept("NIEMA00000", f.parentId, f.childId)).rejects.toThrow(/invite_not_found/);
  });

  it("uczeń z zaproszenia płaci niższą prowizję (source own w rezerwacji)", async () => {
    const { rows: off } = await db.query<{ id: string }>(
      `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60) values ($1, 1, '{liceum}', '{online}', 8000) returning id`,
      [f.otherTutorId],
    );
    await db.query("update public.tutors set status = 'active', payouts_enabled = true where id = $1", [f.otherTutorId]);
    const start = new Date(Date.now() + 900 * 3_600_000).toISOString();
    await db.query(
      `select * from public.create_booking_hold($1, $2, $3, 'single', $4, 60::smallint, 'online', null, null, 8000, 340, 7660, 35)`,
      [f.otherParentId, f.otherChildId, off[0].id, start],
    );
    // hold nie nadpisuje źródła pary
    expect(await source(f.otherTutorId, f.otherChildId)).toBe("own");
  });
});
