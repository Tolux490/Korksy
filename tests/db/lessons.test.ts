import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, insertLesson, seedFixture, sqlState } from "./harness";

const STATUSES = [
  "held",
  "scheduled",
  "confirmed",
  "expired",
  "cancelled",
  "completed",
  "disputed",
  "paid_out",
  "refunded",
] as const;
type Status = (typeof STATUSES)[number];

// SPEC.md "Reguły przejść" 1:1
const ALLOWED: ReadonlyArray<[Status, Status]> = [
  ["held", "confirmed"],
  ["held", "expired"],
  ["expired", "confirmed"],
  ["scheduled", "confirmed"],
  ["scheduled", "expired"],
  ["scheduled", "cancelled"],
  ["confirmed", "cancelled"],
  ["confirmed", "completed"],
  ["completed", "disputed"],
  ["completed", "paid_out"],
  ["disputed", "paid_out"],
  ["disputed", "refunded"],
  ["disputed", "cancelled"],
];

// Ścieżka od statusu początkowego (insert) do danego statusu.
const PATH_TO: Record<Status, Status[]> = {
  held: ["held"],
  scheduled: ["scheduled"],
  confirmed: ["confirmed"],
  expired: ["held", "expired"],
  cancelled: ["confirmed", "cancelled"],
  completed: ["confirmed", "completed"],
  disputed: ["confirmed", "completed", "disputed"],
  paid_out: ["confirmed", "completed", "paid_out"],
  refunded: ["confirmed", "completed", "disputed", "refunded"],
};

let db: PGlite;
let f: Fixture;
let slot = 0;

/** Każda lekcja w osobnym, nienachodzącym slocie. */
function nextSlot() {
  slot += 1;
  const start = new Date(Date.UTC(2030, 0, 1, 0, 0) + slot * 2 * 3600_000);
  const end = new Date(start.getTime() + 3600_000);
  return { start: start.toISOString(), end: end.toISOString() };
}

async function lessonIn(status: Status): Promise<string> {
  const [initial, ...rest] = PATH_TO[status];
  const id = await insertLesson(db, f, { ...nextSlot(), status: initial });
  for (const to of rest) await transition(id, to);
  return id;
}

async function transition(id: string, to: Status, opts: { reason?: string; force?: boolean } = {}) {
  const { rows } = await db.query<{ status: Status; completion_reason: string | null }>(
    "select status, completion_reason from public.transition_lesson($1, $2, $3, $4, null, $5)",
    [id, to, f.tutorId, opts.reason ?? null, opts.force ?? false],
  );
  return rows[0];
}

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

describe("transition_lesson", () => {
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      if (from === to) continue;
      const allowed = ALLOWED.some(([a, b]) => a === from && b === to);
      it(`${from} -> ${to}: ${allowed ? "dozwolone" : "zabronione"}`, async () => {
        const id = await lessonIn(from);
        if (allowed) {
          const row = await transition(id, to);
          expect(row.status).toBe(to);
        } else {
          await expect(transition(id, to)).rejects.toThrow(/invalid_transition/);
        }
      });
    }
  }

  it("zapisuje każde przejście w lesson_events (także utworzenie)", async () => {
    const id = await lessonIn("paid_out");
    const { rows } = await db.query<{ from_status: string | null; to_status: string }>(
      "select from_status, to_status from public.lesson_events where lesson_id = $1 order by id",
      [id],
    );
    expect(rows).toEqual([
      { from_status: null, to_status: "confirmed" },
      { from_status: "confirmed", to_status: "completed" },
      { from_status: "completed", to_status: "paid_out" },
    ]);
  });

  it("ponowienie tego samego przejścia jest no-opem (zdublowany webhook)", async () => {
    const id = await lessonIn("confirmed");
    await transition(id, "confirmed");
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from public.lesson_events where lesson_id = $1",
      [id],
    );
    expect(rows[0].n).toBe(1);
  });

  it("completed bez powodu dostaje completion_reason = attended", async () => {
    const id = await lessonIn("confirmed");
    expect((await transition(id, "completed")).completion_reason).toBe("attended");
  });

  it("przyjmuje completion_reason = late_cancel", async () => {
    const id = await lessonIn("confirmed");
    const { rows } = await db.query<{ completion_reason: string }>(
      "select completion_reason from public.transition_lesson($1, 'completed', $2, 'późne odwołanie', 'late_cancel')",
      [id, f.parentId],
    );
    expect(rows[0].completion_reason).toBe("late_cancel");
  });

  it("cancelled zapisuje kto i kiedy odwołał", async () => {
    const id = await lessonIn("confirmed");
    await db.query("select public.transition_lesson($1, 'cancelled', $2, 'odwołanie ucznia')", [id, f.parentId]);
    const { rows } = await db.query<{ cancelled_by: string; cancelled_at: Date | null }>(
      "select cancelled_by, cancelled_at from public.lessons where id = $1",
      [id],
    );
    expect(rows[0].cancelled_by).toBe(f.parentId);
    expect(rows[0].cancelled_at).not.toBeNull();
  });

  it("wymuszone przejście (admin) wymaga powodu", async () => {
    const id = await lessonIn("paid_out");
    await expect(transition(id, "confirmed", { force: true })).rejects.toThrow(/reason_required/);
    const row = await transition(id, "refunded", { force: true, reason: "decyzja admina" });
    expect(row.status).toBe("refunded");
  });

  it("zabrania bezpośredniej zmiany statusu z pominięciem transition_lesson", async () => {
    const id = await lessonIn("confirmed");
    await expect(
      db.query("update public.lessons set status = 'completed' where id = $1", [id]),
    ).rejects.toThrow(/transition_lesson/);
  });

  it("nie pozwala utworzyć lekcji w statusie innym niż held/scheduled/confirmed", async () => {
    await expect(insertLesson(db, f, { ...nextSlot(), status: "completed" })).rejects.toThrow(
      /can only be created/,
    );
  });

  it("zwykły użytkownik nie może wywołać transition_lesson", async () => {
    const id = await lessonIn("confirmed");
    await expect(
      as(db, "authenticated", f.tutorId, (tx) =>
        tx.query("select public.transition_lesson($1, 'completed', $2)", [id, f.tutorId]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("brak podwójnej rezerwacji (lessons_no_overlap)", () => {
  it("blokuje nachodzące lekcje w statusach held/scheduled/confirmed", async () => {
    for (const status of ["held", "scheduled", "confirmed"] as const) {
      const s = nextSlot();
      await insertLesson(db, f, { ...s, status });
      const overlap = {
        start: new Date(new Date(s.start).getTime() + 30 * 60_000).toISOString(),
        end: new Date(new Date(s.end).getTime() + 30 * 60_000).toISOString(),
      };
      const error = await insertLesson(db, f, { ...overlap, status: "held" }).catch((e) => e);
      expect(sqlState(error)).toBe("23P01");
    }
  });

  it("pozwala na lekcje stykające się końcem i początkiem", async () => {
    const s = nextSlot();
    await insertLesson(db, f, s);
    const next = { start: s.end, end: new Date(new Date(s.end).getTime() + 3600_000).toISOString() };
    await expect(insertLesson(db, f, next)).resolves.toBeTypeOf("string");
  });

  it("zwalnia slot po wygaśnięciu blokady", async () => {
    const s = nextSlot();
    const id = await insertLesson(db, f, { ...s, status: "held" });
    await transition(id, "expired");
    await expect(insertLesson(db, f, { ...s, status: "held" })).resolves.toBeTypeOf("string");
  });

  it("spóźniona płatność: expired -> confirmed odrzucone, gdy slot zajęty", async () => {
    const s = nextSlot();
    const late = await insertLesson(db, f, { ...s, status: "held" });
    await transition(late, "expired");
    await insertLesson(db, f, { ...s, status: "confirmed" });
    const error = await transition(late, "confirmed").catch((e) => e);
    expect(sqlState(error)).toBe("23P01");
  });

  it("dwóch różnych korepetytorów może mieć lekcje o tej samej godzinie", async () => {
    const s = nextSlot();
    await insertLesson(db, f, s);
    const { rows } = await db.query<{ id: string }>(
      `insert into public.bookings (payer_id, tutor_id, student_id, type, duration_min, mode, total_amount)
       values ($1, $2, $3, 'single', 60, 'online', 8000) returning id`,
      [f.otherParentId, f.otherTutorId, f.otherChildId],
    );
    await expect(
      insertLesson(
        db,
        { bookingId: rows[0].id, tutorId: f.otherTutorId, childId: f.otherChildId },
        s,
      ),
    ).resolves.toBeTypeOf("string");
  });
});
