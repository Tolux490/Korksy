import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { computeSplit, type FeeSettings } from "@/lib/money/split";
import { createDb, createUser, type Fixture, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;
let hour = 0;

const HOUR = 3_600_000;
/** Kolejny termin w przyszłości, co 2 h (lekcje jednego korepetytora nie kolidują). */
const nextStart = () => new Date(Date.now() + 100 * HOUR + (hour += 2) * HOUR).toISOString();
const pgArray = (values: unknown[]) => `{${values.join(",")}}`;

async function newTutor(price60: number) {
  const id = await createUser(db, { email: `pkg${Math.random()}@t.pl`, fullName: "Pakiet Tutor", role: "tutor" });
  await db.query("update public.tutors set status = 'active', stripe_account_id = $2, payouts_enabled = true where id = $1", [id, `acct_${id}`]);
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60, package4_discount_pct, package8_discount_pct)
     values ($1, 1, '{liceum}', '{online}', $2, 5, 10) returning id`,
    [id, price60],
  );
  return { tutorId: id, offeringId: rows[0].id };
}

async function confirm(bookingId: string, amount: number, pm: string | null = null) {
  return (
    await db.query<{ lesson_id: string; outcome: string }>(
      "select * from public.confirm_booking_payment($1, $2, $3, $4, 'card', $5, $6)",
      [bookingId, `cs_${bookingId}`, `pi_${bookingId}`, `ch_${bookingId}`, amount, pm],
    )
  ).rows;
}

const lessonRow = async (id: string) =>
  (await db.query<{ status: string; price: number; tutor_net: number; platform_fee: number }>(
    "select status, price, tutor_net, platform_fee from public.lessons where id = $1",
    [id],
  )).rows[0];
const packageRow = async (id: string) =>
  (await db.query<{ lessons_used: number; status: string; valid_until: Date }>(
    "select lessons_used, status, valid_until from public.package_purchases where id = $1",
    [id],
  )).rows[0];

async function buyPackage(offeringId: string, total: 4 | 8, amount: number) {
  const { rows } = await db.query<{ booking_id: string; lesson_id: string; payment_id: string; package_id: string }>(
    "select * from public.create_package_hold($1, $2, $3, $4, $5, 60::smallint, 'online', null, null, $6, 35)",
    [f.parentId, f.childId, offeringId, total, nextStart(), amount],
  );
  return rows[0];
}

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

describe("compute_platform_fee = computeSplit (TS)", () => {
  it("te same wyniki dla planów, źródeł i kwot brzegowych", async () => {
    const fees: FeeSettings = (
      await db.query<{ value: FeeSettings }>("select value from public.settings where key = 'fees'")
    ).rows[0].value;
    for (const price of [0, 1, 50, 99, 3333, 6999, 7001, 8000, 12345]) {
      for (const plan of ["free", "pro"] as const) {
        for (const source of ["marketplace", "own"] as const) {
          const { rows } = await db.query<{ fee: number }>("select public.compute_platform_fee($1, $2, $3) as fee", [price, plan, source]);
          expect(rows[0].fee, `${price} ${plan} ${source}`).toBe(computeSplit(price, plan, source, fees).platformFee);
        }
      }
    }
  });
});

describe("pakiet 8 lekcji", () => {
  it("od zakupu do 8 wypłat: suma lekcji = cena pakietu, suma przelewów = kwota dla korepetytora", async () => {
    const { tutorId, offeringId } = await newTutor(7777);
    const amount = Math.round(8 * 7777 * 0.9); // 55994 — nie dzieli się przez 8
    const p = await buyPackage(offeringId, 8, amount);

    expect((await lessonRow(p.lesson_id)).status).toBe("held");
    await confirm(p.booking_id, amount);
    expect((await lessonRow(p.lesson_id)).status).toBe("confirmed");

    const lessonIds = [p.lesson_id];
    for (let i = 0; i < 7; i += 1) {
      const { rows } = await db.query<{ id: string }>(
        "select public.book_from_package($1, $2, $3, 'online', null) as id",
        [p.package_id, f.parentId, nextStart()],
      );
      lessonIds.push(rows[0].id);
    }
    expect((await packageRow(p.package_id)).lessons_used).toBe(8);
    await expect(
      db.query("select public.book_from_package($1, $2, $3, 'online', null)", [p.package_id, f.parentId, nextStart()]),
    ).rejects.toThrow(/package_used_up/);

    const lessons = await Promise.all(lessonIds.map(lessonRow));
    expect(lessons.slice(0, 7).every((l) => l.price === 6999)).toBe(true);
    expect(lessons[7].price).toBe(7001); // ostatnia bierze resztę z zaokrągleń
    expect(lessons.reduce((s, l) => s + l.price, 0)).toBe(amount);

    // wszystkie lekcje odbyte dawno temu (po oknie sporu)
    for (const [i, id] of lessonIds.entries()) {
      await db.query(
        "update public.lessons set starts_at = now() - make_interval(hours => $2), ends_at = now() - make_interval(hours => $2 - 1) where id = $1",
        [id, 100 + i * 2],
      );
      await db.query("select public.mark_lesson_outcome($1, $2, 'attended')", [id, tutorId]);
    }

    const due = (await db.query<{ lesson_id: string; tutor_net: number; ready: boolean; charge_id: string }>(
      "select * from public.payouts_due(500) where tutor_id = $1",
      [tutorId],
    )).rows;
    expect(due).toHaveLength(8);
    expect(due.every((d) => d.ready && d.charge_id === `ch_${p.booking_id}`)).toBe(true); // wspólny source_transaction

    for (const d of due) await db.query("select public.record_payout($1, $2, $3)", [d.lesson_id, `tr_${d.lesson_id}`, d.tutor_net]);
    const transfers = (await db.query<{ amount: number }>("select amount from public.transfers where tutor_id = $1", [tutorId])).rows;
    expect(transfers).toHaveLength(8);
    const expectedNet = lessons.reduce((s, l) => s + l.tutor_net, 0);
    expect(transfers.reduce((s, t) => s + t.amount, 0)).toBe(expectedNet);
    expect(expectedNet + lessons.reduce((s, l) => s + l.platform_fee, 0)).toBe(amount);
  });
});

describe("pakiet — zasady", () => {
  it("cena pakietu liczona w bazie (rabat korepetytora) — inna kwota odrzucona", async () => {
    const { offeringId } = await newTutor(8000);
    await expect(buyPackage(offeringId, 4, 32000)).rejects.toThrow(/invalid_amounts/);
    await expect(buyPackage(offeringId, 4, 30400)).resolves.toBeDefined(); // 4 × 80 zł − 5%
  });

  it("odwołanie w terminie: lekcja wraca do pakietu; późne: zużyta", async () => {
    const { tutorId, offeringId } = await newTutor(8000);
    const p = await buyPackage(offeringId, 4, 30400);
    await confirm(p.booking_id, 30400);
    const { rows } = await db.query<{ id: string }>("select public.book_from_package($1, $2, $3, 'online', null) as id", [p.package_id, f.parentId, nextStart()]);
    expect((await packageRow(p.package_id)).lessons_used).toBe(2);

    await db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [rows[0].id, f.parentId]);
    expect((await packageRow(p.package_id)).lessons_used).toBe(1);

    await db.query("select public.cancel_lesson($1, $2, 'student', 'late_cancel')", [p.lesson_id, f.parentId]);
    expect((await packageRow(p.package_id)).lessons_used).toBe(1);
    expect(tutorId).toBeTruthy();
  });

  it("nieopłacony pakiet nie działa; lekcja nie może wypaść po terminie ważności", async () => {
    const { offeringId } = await newTutor(8000);
    const p = await buyPackage(offeringId, 4, 30400);
    await expect(
      db.query("select public.book_from_package($1, $2, $3, 'online', null)", [p.package_id, f.parentId, nextStart()]),
    ).rejects.toThrow(/package_not_active/);
    await confirm(p.booking_id, 30400);
    const late = new Date(Date.now() + 70 * 24 * HOUR).toISOString();
    await expect(
      db.query("select public.book_from_package($1, $2, $3, 'online', null)", [p.package_id, f.parentId, late]),
    ).rejects.toThrow(/package_expires_before_lesson/);
    await expect(
      db.query("select public.book_from_package($1, $2, $3, 'online', null)", [p.package_id, f.otherParentId, nextStart()]),
    ).rejects.toThrow(/not_package_owner/);
  });

  it("po terminie ważności: proporcjonalny zwrot za niewykorzystane lekcje", async () => {
    const { offeringId } = await newTutor(8000);
    const p = await buyPackage(offeringId, 4, 30400);
    await confirm(p.booking_id, 30400);
    await db.query("update public.package_purchases set valid_until = now() - interval '1 day' where id = $1", [p.package_id]);
    const due = (await db.query<{ package_id: string; refund_amount: number }>("select * from public.packages_to_expire()")).rows;
    const row = due.find((d) => d.package_id === p.package_id)!;
    expect(row.refund_amount).toBe(30400 - 7600); // 1 z 4 lekcji wykorzystana
    await db.query("select public.record_package_expiry($1, $2, 're_test')", [p.package_id, row.refund_amount]);
    expect((await packageRow(p.package_id)).status).toBe("expired");
    const refunds = (await db.query<{ amount: number }>("select amount from public.refunds where stripe_refund_id = 're_test'")).rows;
    expect(refunds).toEqual([{ amount: 22800 }]);
  });

  it("spóźniona płatność, termin 1. lekcji zajęty: pakiet ważny, lekcja wraca do puli", async () => {
    const { tutorId, offeringId } = await newTutor(8000);
    const start = nextStart();
    const { rows } = await db.query<{ booking_id: string; lesson_id: string; package_id: string }>(
      "select * from public.create_package_hold($1, $2, $3, 4::smallint, $4, 60::smallint, 'online', null, null, 30400, 35)",
      [f.parentId, f.childId, offeringId, start],
    );
    const p = rows[0];
    await db.query("select public.fail_booking_payment($1, 'checkout_expired')", [p.booking_id]);
    // ktoś inny bierze termin
    const other = await db.query<{ id: string }>(
      `insert into public.bookings (payer_id, tutor_id, student_id, type, duration_min, mode, total_amount)
       values ($1, $2, $3, 'single', 60, 'online', 8000) returning id`,
      [f.otherParentId, tutorId, f.otherChildId],
    );
    await db.query(
      `insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, status, price)
       values ($1, $2, $3, $4, $4::timestamptz + interval '1 hour', 'online', 'confirmed', 8000)`,
      [other.rows[0].id, tutorId, f.otherChildId, start],
    );
    expect(await confirm(p.booking_id, 30400)).toEqual([{ lesson_id: p.lesson_id, outcome: "conflict" }]);
    expect((await packageRow(p.package_id)).lessons_used).toBe(0);
    const b = await db.query<{ status: string }>("select status from public.bookings where id = $1", [p.booking_id]);
    expect(b.rows[0].status).toBe("confirmed");
  });
});

describe("seria cotygodniowa", () => {
  const weekly = (n: number) => {
    const first = Date.parse(nextStart()) + 50 * HOUR;
    hour += n * 170;
    return Array.from({ length: n }, (_, i) => new Date(first + i * 7 * 24 * HOUR).toISOString());
  };

  async function series(offeringId: string, starts: string[], mode: "upfront" | "weekly") {
    const { rows } = await db.query<{ booking_id: string; payment_id: string; lesson_ids: string[] }>(
      "select * from public.create_series_hold($1, $2, $3, $4, 60::smallint, 'online', null, null, $5, 8000, 35)",
      [f.parentId, f.childId, offeringId, pgArray(starts), mode],
    );
    return rows[0];
  }

  it("z góry: wszystkie lekcje held, jedna płatność za całość, potwierdzenie wszystkich", async () => {
    const { offeringId } = await newTutor(8000);
    const s = await series(offeringId, weekly(4), "upfront");
    const pay = await db.query<{ amount: number }>("select amount from public.payments where id = $1", [s.payment_id]);
    expect(pay.rows[0].amount).toBe(32000);
    expect((await Promise.all(s.lesson_ids.map(lessonRow))).map((l) => l.status)).toEqual(["held", "held", "held", "held"]);
    await confirm(s.booking_id, 32000);
    expect((await Promise.all(s.lesson_ids.map(lessonRow))).every((l) => l.status === "confirmed")).toBe(true);
  });

  it("co tydzień: pierwsza opłacona od razu, reszta scheduled i blokuje kalendarz; zapis karty", async () => {
    const { tutorId, offeringId } = await newTutor(8000);
    const starts = weekly(3);
    const s = await series(offeringId, starts, "weekly");
    expect((await Promise.all(s.lesson_ids.map(lessonRow))).map((l) => l.status)).toEqual(["held", "scheduled", "scheduled"]);

    await confirm(s.booking_id, 8000, "pm_card_saved");
    expect((await lessonRow(s.lesson_ids[0])).status).toBe("confirmed");
    expect((await lessonRow(s.lesson_ids[1])).status).toBe("scheduled");
    const b = await db.query<{ stripe_payment_method_id: string; status: string }>(
      "select stripe_payment_method_id, status from public.bookings where id = $1",
      [s.booking_id],
    );
    expect(b.rows[0]).toEqual({ stripe_payment_method_id: "pm_card_saved", status: "confirmed" });

    // scheduled blokuje termin w kalendarzu
    const other = await db.query<{ id: string }>(
      `insert into public.bookings (payer_id, tutor_id, student_id, type, duration_min, mode, total_amount)
       values ($1, $2, $3, 'single', 60, 'online', 8000) returning id`,
      [f.otherParentId, tutorId, f.otherChildId],
    );
    const clash = await db
      .query(
        `insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, status, hold_expires_at, price)
         values ($1, $2, $3, $4, $4::timestamptz + interval '1 hour', 'online', 'held', now() + interval '30 minutes', 8000)`,
        [other.rows[0].id, tutorId, f.otherChildId, starts[1]],
      )
      .catch((e) => e);
    expect(sqlState(clash)).toBe("23P01");
  });

  it("obciążenie 72 h przed: lekcja w kolejce, płatność → confirmed; bez płatności 24 h przed → expired", async () => {
    const { offeringId } = await newTutor(8000);
    const s = await series(offeringId, weekly(3), "weekly");
    await confirm(s.booking_id, 8000, "pm_card_saved");
    await db.query("update public.profiles set stripe_customer_id = 'cus_test' where id = $1", [f.parentId]);

    // druga lekcja za 48 h, trzecia za 12 h
    await db.query("update public.lessons set starts_at = now() + interval '48 hours', ends_at = now() + interval '49 hours' where id = $1", [s.lesson_ids[1]]);
    await db.query("update public.lessons set starts_at = now() + interval '12 hours', ends_at = now() + interval '13 hours' where id = $1", [s.lesson_ids[2]]);

    const due = (await db.query<{ lesson_id: string; payment_method_id: string; customer_id: string }>(
      "select * from public.scheduled_lessons_due(72)",
    )).rows.filter((r) => s.lesson_ids.includes(r.lesson_id));
    expect(due.map((d) => d.lesson_id)).toEqual([s.lesson_ids[1]]); // trzecia już po terminie płatności
    expect(due[0]).toMatchObject({ payment_method_id: "pm_card_saved", customer_id: "cus_test" });

    await db.query("select public.create_lesson_payment($1)", [s.lesson_ids[1]]);
    const outcome = await db.query<{ o: string }>(
      "select public.confirm_lesson_payment($1, 'pi_w2', 'ch_w2', 'card', 8000) as o",
      [s.lesson_ids[1]],
    );
    expect(outcome.rows[0].o).toBe("confirmed");
    expect((await lessonRow(s.lesson_ids[1])).status).toBe("confirmed");
    expect((await db.query("select * from public.scheduled_lessons_due(72) where lesson_id = $1", [s.lesson_ids[1]])).rows).toHaveLength(0);

    await db.query("select public.expire_unpaid_scheduled()");
    expect((await lessonRow(s.lesson_ids[2])).status).toBe("expired");
  });

  it("odwołanie lekcji serii przed płatnością: cancelled, bez zwrotu", async () => {
    const { offeringId } = await newTutor(8000);
    const s = await series(offeringId, weekly(2), "weekly");
    await confirm(s.booking_id, 8000, "pm_x");
    await expect(db.query("select public.cancel_lesson($1, $2, 'student', 'refund')", [s.lesson_ids[1], f.parentId])).rejects.toThrow(/invalid_outcome/);
    await db.query("select public.cancel_lesson($1, $2, 'student', 'free')", [s.lesson_ids[1], f.parentId]);
    expect((await lessonRow(s.lesson_ids[1])).status).toBe("cancelled");
  });
});
