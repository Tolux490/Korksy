import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture } from "./harness";

let db: PGlite;
let f: Fixture;
let offeringId: string;
let slotId: string;
let bookingId: string;

const warsawToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const isoDow = (date: string) => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const at = async (date: string, time: string) =>
  (await db.query<{ t: string }>("select (($1::date + $2::time) at time zone 'Europe/Warsaw')::text as t", [date, time])).rows[0].t;

const lessons = async () =>
  (
    await db.query<{ id: string; day: string; status: string }>(
      "select id, (starts_at at time zone 'Europe/Warsaw')::date::text as day, status from public.lessons where booking_id = $1 order by starts_at",
      [bookingId],
    )
  ).rows;
const notifications = async (user: string, type: string) =>
  (await db.query("select 1 from public.notifications where user_id = $1 and type = $2", [user, type])).rows.length;

const first = addDays(warsawToday(), 2);

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  offeringId = (
    await db.query<{ id: string }>(
      "insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60) values ($1, (select min(id) from public.subjects), '{liceum}', '{online}', 8000) returning id",
      [f.tutorId],
    )
  ).rows[0].id;
});

describe("stały termin", () => {
  it("korepetytor proponuje; tylko uczniowi, z którym pracuje; rodzic dostaje powiadomienie", async () => {
    const propose = (student: string) =>
      db.query<{ id: string }>("select public.propose_standing_slot($1, $2, $3, $4::smallint, '17:00'::time, 60::smallint, 'online', '', $5::date, 'wtorki matma') as id", [
        f.tutorId,
        student,
        offeringId,
        isoDow(first),
        first,
      ]);
    await expect(propose(f.otherChildId)).rejects.toThrow(/student_not_linked/);
    slotId = (await propose(f.childId)).rows[0].id;
    expect(await notifications(f.parentId, "standing_proposed")).toBe(1);
    await expect(propose(f.childId)).rejects.toThrow(/standing_duplicate/);

    const seen = (user: string) => as(db, "authenticated", user, async (tx) => (await tx.query("select id from public.standing_slots")).rows.length);
    expect(await seen(f.parentId)).toBe(1);
    expect(await seen(f.tutorId)).toBe(1);
    expect(await seen(f.otherParentId)).toBe(0);
  });

  it("po potwierdzeniu i opłaceniu pierwszej lekcji dokłada kolejne tygodnie do 4 tygodni naprzód", async () => {
    const starts = [await at(first, "17:00"), await at(addDays(first, 7), "17:00")];
    bookingId = (
      await db.query<{ booking_id: string }>(
        "select booking_id from public.create_series_hold($1, $2, $3, $4::timestamptz[], 60::smallint, 'online', '', '', 'weekly', 8000, 35)",
        [f.parentId, f.childId, offeringId, `{${starts.map((s) => `"${s}"`).join(",")}}`],
      )
    ).rows[0].booking_id;
    await db.query("select public.attach_standing_booking($1, $2, $3, false)", [slotId, f.parentId, bookingId]);

    // czeka na płatność: nic nie dokładamy
    expect((await db.query<{ n: number }>("select public.extend_standing_slot($1) as n", [slotId])).rows[0].n).toBe(0);

    await db.query("update public.bookings set status = 'confirmed' where id = $1", [bookingId]);
    const held = (await lessons()).find((l) => l.status === "held")!;
    await db.query("select public.transition_lesson($1, 'confirmed', null, 'paid')", [held.id]);

    const added = (await db.query<{ n: number }>("select public.extend_standing_slot($1) as n", [slotId])).rows[0].n;
    expect(added).toBe(2);
    expect((await lessons()).map((l) => [l.day, l.status])).toEqual([
      [first, "confirmed"],
      [addDays(first, 7), "scheduled"],
      [addDays(first, 14), "scheduled"],
      [addDays(first, 21), "scheduled"],
    ]);
    expect((await db.query<{ n: number }>("select public.extend_standing_slot($1) as n", [slotId])).rows[0].n).toBe(0);
  });

  it("opuszczony tydzień nie wraca przy kolejnym dokładaniu", async () => {
    const week3 = (await lessons()).find((l) => l.day === addDays(first, 14))!;
    await expect(db.query("select public.skip_standing_lesson($1, $2)", [week3.id, f.otherParentId])).rejects.toThrow(/lesson_not_found/);
    await db.query("select public.skip_standing_lesson($1, $2)", [week3.id, f.parentId]);
    await db.query("select public.extend_standing_slot($1)", [slotId]);
    expect((await lessons()).find((l) => l.day === addDays(first, 14))!.status).toBe("cancelled");
    expect((await lessons()).filter((l) => l.day === addDays(first, 14))).toHaveLength(1);
  });

  it("zmiana godziny od dnia: nieopłacone przenosi, opłacona zostaje, jedno powiadomienie zamiast wielu", async () => {
    const before = await notifications(f.parentId, "lesson_cancelled");
    await db.query("select public.update_standing_slot($1, $2, $3::smallint, '18:30'::time, $4::date)", [slotId, f.tutorId, isoDow(first), addDays(first, 1)]);
    const rows = await db.query<{ day: string; time: string; status: string }>(
      "select (starts_at at time zone 'Europe/Warsaw')::date::text as day, to_char(starts_at at time zone 'Europe/Warsaw', 'HH24:MI') as time, status from public.lessons where booking_id = $1 and status in ('confirmed', 'scheduled') order by starts_at",
      [bookingId],
    );
    expect(rows.rows[0]).toEqual({ day: first, time: "17:00", status: "confirmed" });
    expect(rows.rows.slice(1).every((r) => r.time === "18:30" && r.status === "scheduled")).toBe(true);
    expect(rows.rows.length).toBeGreaterThan(1);
    expect(await notifications(f.parentId, "lesson_cancelled")).toBe(before);
    expect(await notifications(f.parentId, "standing_changed")).toBe(1);
  });

  it("koniec: nieopłacone lekcje znikają, opłacona zostaje, druga strona dostaje powiadomienie", async () => {
    await db.query("select public.end_standing_slot($1, $2)", [slotId, f.parentId]);
    const statuses = (await lessons()).map((l) => l.status);
    expect(statuses).not.toContain("scheduled");
    expect(statuses).toContain("confirmed");
    expect((await db.query<{ status: string }>("select status from public.standing_slots where id = $1", [slotId])).rows[0].status).toBe("ended");
    expect(await notifications(f.tutorId, "standing_ended")).toBe(1);
    await expect(db.query("select public.end_standing_slot($1, $2)", [slotId, f.parentId])).rejects.toThrow(/standing_not_available/);
  });
});

describe("seria co tydzień: nieopłacona pierwsza lekcja", () => {
  const hold = async (offset: number) => {
    const day = addDays(warsawToday(), offset);
    const starts = [await at(day, "09:00"), await at(addDays(day, 7), "09:00"), await at(addDays(day, 14), "09:00")];
    return (
      await db.query<{ booking_id: string }>(
        "select booking_id from public.create_series_hold($1, $2, $3, $4::timestamptz[], 60::smallint, 'online', '', '', 'weekly', 8000, 35)",
        [f.parentId, f.siblingId, offeringId, `{${starts.map((x) => `"${x}"`).join(",")}}`],
      )
    ).rows[0].booking_id;
  };
  const statuses = async (booking: string) =>
    (await db.query<{ status: string }>("select status from public.lessons where booking_id = $1 order by starts_at", [booking])).rows.map((r) => r.status);

  it("przerwana płatność: wygasa cała rezerwacja, także kolejne tygodnie", async () => {
    const booking = await hold(30);
    expect(await statuses(booking)).toEqual(["held", "scheduled", "scheduled"]);
    await db.query("select public.fail_booking_payment($1, 'checkout_cancelled')", [booking]);
    expect(await statuses(booking)).toEqual(["expired", "expired", "expired"]);
  });

  it("minęło 35 minut: to samo przy automatycznym wygaszaniu", async () => {
    const booking = await hold(40);
    await db.query("update public.lessons set hold_expires_at = now() - interval '1 minute' where booking_id = $1 and status = 'held'", [booking]);
    await db.query("select public.expire_stale_holds()");
    expect(await statuses(booking)).toEqual(["expired", "expired", "expired"]);
    expect((await db.query<{ status: string }>("select status from public.bookings where id = $1", [booking])).rows[0].status).toBe("expired");
  });
});

