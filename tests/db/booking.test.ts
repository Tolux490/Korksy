import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;
let offeringId: string;
let day = 0;

/** Kolejny wolny termin w przyszłości (każdy test na innym dniu). */
function nextStart() {
  day += 1;
  return new Date(Date.UTC(2031, 0, 1, 15) + day * 86_400_000).toISOString();
}

interface HoldArgs {
  payer?: string;
  student?: string;
  type?: "single" | "trial";
  start?: string;
  duration?: number;
  mode?: string;
  price?: number;
  fee?: number;
  net?: number;
  confirmNow?: boolean;
  address?: string | null;
}

async function hold(a: HoldArgs = {}) {
  const price = a.price ?? 8000;
  const { rows } = await db.query<{ booking_id: string; lesson_id: string; payment_id: string | null }>(
    `select * from public.create_booking_hold($1, $2, $3, $4, $5, $6, $7, 'notatka', $8, $9, $10, $11, 35, $12)`,
    [
      a.payer ?? f.parentId,
      a.student ?? f.childId,
      offeringId,
      a.type ?? "single",
      a.start ?? nextStart(),
      a.duration ?? 60,
      a.mode ?? "online",
      a.address ?? null,
      price,
      a.fee ?? Math.round(price * 0.15),
      a.net ?? price - Math.round(price * 0.15),
      a.confirmNow ?? false,
    ],
  );
  return rows[0];
}

async function lesson(id: string) {
  const { rows } = await db.query<{ status: string; meeting_url: string | null; address: string | null; hold_expires_at: Date | null }>(
    "select status, meeting_url, address, hold_expires_at from public.lessons where id = $1",
    [id],
  );
  return rows[0];
}

async function confirm(bookingId: string, amount = 8000) {
  const { rows } = await db.query<{ lesson_id: string; outcome: string }>(
    "select * from public.confirm_booking_payment($1, $3, $4, $5, 'blik', $2)",
    // identyfikatory Stripe są unikalne per płatność
    [bookingId, amount, `cs_${bookingId}`, `pi_${bookingId}`, `ch_${bookingId}`],
  );
  return rows;
}

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  await db.query("update public.tutors set address = 'ul. Testowa 1, Warszawa' where id = $1", [f.tutorId]);
  const { rows } = await db.query<{ id: string }>(
    `insert into public.tutor_offerings (tutor_id, subject_id, levels, modes, price_60, price_90)
     values ($1, 1, '{liceum}', '{online,at_tutor}', 8000, 11000) returning id`,
    [f.tutorId],
  );
  offeringId = rows[0].id;
});

describe("create_booking_hold", () => {
  it("tworzy rezerwację pending, lekcję held z blokadą i płatność pending", async () => {
    const h = await hold();
    const l = await lesson(h.lesson_id);
    expect(l.status).toBe("held");
    expect(l.hold_expires_at!.getTime() - Date.now()).toBeGreaterThan(34 * 60_000);
    const { rows } = await db.query<{ status: string; amount: number }>("select status, amount from public.payments where id = $1", [
      h.payment_id,
    ]);
    expect(rows[0]).toEqual({ status: "pending", amount: 8000 });
    const link = await db.query("select source from public.tutor_students where tutor_id = $1 and student_id = $2", [f.tutorId, f.childId]);
    expect(link.rows).toEqual([{ source: "marketplace" }]);
  });

  it("drugi rodzic nie zajmie tego samego terminu (23P01)", async () => {
    const start = nextStart();
    await hold({ start });
    const error = await hold({ start, payer: f.otherParentId, student: f.otherChildId }).catch((e) => e);
    expect(sqlState(error)).toBe("23P01");
  });

  it("wygasła blokada zwalnia termin od razu przy następnej próbie (bez czekania na cron)", async () => {
    const start = nextStart();
    const first = await hold({ start });
    await db.query("update public.lessons set hold_expires_at = now() - interval '1 minute' where id = $1", [first.lesson_id]);
    const second = await hold({ start, payer: f.otherParentId, student: f.otherChildId });
    expect((await lesson(first.lesson_id)).status).toBe("expired");
    expect((await lesson(second.lesson_id)).status).toBe("held");
    const b = await db.query<{ status: string }>("select status from public.bookings where id = $1", [first.booking_id]);
    expect(b.rows[0].status).toBe("expired");
  });

  it("waliduje: cudze dziecko, forma i długość spoza oferty, przeszłość, kwoty, rola płacącego", async () => {
    await expect(hold({ student: f.otherChildId })).rejects.toThrow(/student_not_owned/);
    await expect(hold({ mode: "at_student" })).rejects.toThrow(/mode_not_offered/);
    await expect(hold({ duration: 45 })).rejects.toThrow(/duration_not_offered/);
    await expect(hold({ start: "2020-01-01T10:00:00Z" })).rejects.toThrow(/start_in_past/);
    await expect(hold({ price: 8000, fee: 1000, net: 1000 })).rejects.toThrow(/invalid_amounts/);
    await expect(hold({ payer: f.tutorId })).rejects.toThrow(/payer_not_allowed/);
  });

  it("tylko serwer: zwykły użytkownik nie wywoła funkcji", async () => {
    await expect(
      as(db, "authenticated", f.parentId, (tx) =>
        tx.query("select public.create_booking_hold(null, null, null, 'single', now(), 60::smallint, 'online', null, null, 0, 0, 0, 35)"),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("confirm_booking_payment", () => {
  it("opłacone: held → confirmed, link Jitsi, rezerwacja potwierdzona, historia w lesson_events", async () => {
    const h = await hold();
    expect(await confirm(h.booking_id)).toEqual([{ lesson_id: h.lesson_id, outcome: "confirmed" }]);
    const l = await lesson(h.lesson_id);
    expect(l.status).toBe("confirmed");
    expect(l.meeting_url).toMatch(/^https:\/\/meet\.jit\.si\/korki-[0-9a-f]{32}$/);
    expect(l.hold_expires_at).toBeNull();
    const p = await db.query<{ status: string; stripe_charge_id: string; method: string }>(
      "select status, stripe_charge_id, method from public.payments where id = $1",
      [h.payment_id],
    );
    expect(p.rows[0]).toEqual({ status: "succeeded", stripe_charge_id: `ch_${h.booking_id}`, method: "blik" });
    const ev = await db.query<{ to_status: string; reason: string }>(
      "select to_status, reason from public.lesson_events where lesson_id = $1 order by id",
      [h.lesson_id],
    );
    expect(ev.rows.map((r) => `${r.to_status}:${r.reason}`)).toEqual(["held:created", "confirmed:payment_succeeded"]);
    const ts = await db.query<{ first_paid_at: Date | null }>(
      "select first_paid_at from public.tutor_students where tutor_id = $1 and student_id = $2",
      [f.tutorId, f.childId],
    );
    expect(ts.rows[0].first_paid_at).not.toBeNull();
  });

  it("zdublowany webhook / powrót z Checkout po webhooku = brak zmian", async () => {
    const h = await hold();
    await confirm(h.booking_id);
    expect(await confirm(h.booking_id)).toEqual([{ lesson_id: h.lesson_id, outcome: "already" }]);
  });

  it("lekcja u korepetytora: adres pojawia się dopiero po opłaceniu", async () => {
    const h = await hold({ mode: "at_tutor" });
    expect((await lesson(h.lesson_id)).address).toBeNull();
    await confirm(h.booking_id);
    expect((await lesson(h.lesson_id)).address).toBe("ul. Testowa 1, Warszawa");
  });

  it("niezgodna kwota: potwierdza, ale oznacza płatność do sprawdzenia", async () => {
    const h = await hold();
    await confirm(h.booking_id, 7000);
    const p = await db.query<{ needs_attention: boolean }>("select needs_attention from public.payments where id = $1", [h.payment_id]);
    expect(p.rows[0].needs_attention).toBe(true);
  });

  it("spóźniona płatność przy wolnym terminie: expired → confirmed", async () => {
    const h = await hold();
    await db.query("select public.fail_booking_payment($1, 'checkout_expired')", [h.booking_id]);
    expect((await lesson(h.lesson_id)).status).toBe("expired");
    expect(await confirm(h.booking_id)).toEqual([{ lesson_id: h.lesson_id, outcome: "confirmed" }]);
    const ev = await db.query<{ reason: string }>(
      "select reason from public.lesson_events where lesson_id = $1 order by id desc limit 1",
      [h.lesson_id],
    );
    expect(ev.rows[0].reason).toBe("late_payment");
  });

  it("spóźniona płatność przy zajętym terminie: conflict + flaga do zwrotu", async () => {
    const start = nextStart();
    const late = await hold({ start });
    await db.query("select public.fail_booking_payment($1, 'checkout_expired')", [late.booking_id]);
    const other = await hold({ start, payer: f.otherParentId, student: f.otherChildId });
    await confirm(other.booking_id);

    expect(await confirm(late.booking_id)).toEqual([{ lesson_id: late.lesson_id, outcome: "conflict" }]);
    expect((await lesson(late.lesson_id)).status).toBe("expired");
    const p = await db.query<{ status: string; needs_attention: boolean }>(
      "select status, needs_attention from public.payments where id = $1",
      [late.payment_id],
    );
    expect(p.rows[0]).toEqual({ status: "succeeded", needs_attention: true });
  });
});

describe("płatności asynchroniczne i nieudane", () => {
  it("extend_booking_hold przedłuża blokadę (np. przelew P24 w toku)", async () => {
    const h = await hold();
    await db.query("select public.extend_booking_hold($1, 24)", [h.booking_id]);
    const l = await lesson(h.lesson_id);
    expect(l.hold_expires_at!.getTime() - Date.now()).toBeGreaterThan(23 * 3_600_000);
  });

  it("fail_booking_payment: termin wraca, płatność failed", async () => {
    const h = await hold();
    await db.query("select public.fail_booking_payment($1, 'async_payment_failed')", [h.booking_id]);
    expect((await lesson(h.lesson_id)).status).toBe("expired");
    const p = await db.query<{ status: string }>("select status from public.payments where id = $1", [h.payment_id]);
    expect(p.rows[0].status).toBe("failed");
  });

  it("slot_inputs nie liczy przeterminowanej blokady jako zajętej", async () => {
    const start = nextStart();
    const h = await hold({ start });
    const busy = async () =>
      (
        await db.query<{ n: number }>(
          `select jsonb_array_length(public.slot_inputs($1, $2::timestamptz - interval '1 day', $2::timestamptz + interval '1 day') -> 'busy') as n`,
          [f.tutorId, start],
        )
      ).rows[0].n;
    expect(await busy()).toBeGreaterThanOrEqual(1);
    const before = await busy();
    await db.query("update public.lessons set hold_expires_at = now() - interval '1 minute' where id = $1", [h.lesson_id]);
    expect(await busy()).toBe(before - 1);
  });
});

describe("lekcja próbna", () => {
  it("darmowa: od razu confirmed, bez płatności; druga próbna u tego korepetytora odrzucona", async () => {
    const h = await hold({ type: "trial", price: 0, fee: 0, net: 0, confirmNow: true, student: f.siblingId });
    expect(h.payment_id).toBeNull();
    expect((await lesson(h.lesson_id)).status).toBe("confirmed");
    await expect(hold({ type: "trial", price: 0, fee: 0, net: 0, confirmNow: true, student: f.siblingId })).rejects.toThrow(
      /trial_already_used/,
    );
  });

  it("confirm_now tylko dla darmowej próbnej", async () => {
    await expect(hold({ confirmNow: true })).rejects.toThrow(/confirm_now_only_for_free_trial/);
  });
});
