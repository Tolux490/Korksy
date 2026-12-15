import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await createDb();
});

/**
 * Jedyne funkcje, które może wywołać klient (anon/authenticated). Każda nowa
 * funkcja jest domyślnie tylko dla serwera — dopisanie jej tutaj to świadoma decyzja.
 */
const CLIENT_CALLABLE = [
  "can_view_lesson",
  "current_user_role",
  "day_part_range",
  "distance_km",
  "find_contact_info",
  "is_active_tutor",
  "is_admin",
  "is_lesson_tutor",
  "is_payer_of_student",
  "is_student_user",
  "offering_price_60",
  "public_display_name",
  "search_tutors",
  "slot_inputs",
  "slugify",
  "tutor_availability_summary",
  "tutor_has_student",
].sort();

/** Tylko dla zalogowanych (np. imię rozmówcy w czacie korepetytora). */
const AUTHENTICATED_ONLY = ["conversation_partner_names"];

async function callable(role: string): Promise<string[]> {
  const { rows } = await db.query<{ proname: string }>(
    `select distinct p.proname
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege($1, p.oid, 'EXECUTE')
     order by 1`,
    [role],
  );
  return rows.map((r) => r.proname);
}

describe("uprawnienia do funkcji", () => {
  it("anon może wywołać tylko funkcje z listy", async () => {
    expect(await callable("anon")).toEqual(CLIENT_CALLABLE);
  });

  it("authenticated może wywołać tylko funkcje z listy", async () => {
    expect(await callable("authenticated")).toEqual([...CLIENT_CALLABLE, ...AUTHENTICATED_ONLY].sort());
  });

  it("funkcje płatności i statusów są tylko dla serwera", async () => {
    for (const fn of ["confirm_booking_payment", "create_booking_hold", "create_direct_booking", "transition_lesson", "fail_booking_payment", "expire_stale_holds"]) {
      const { rows } = await db.query<{ anon: boolean; auth: boolean; service: boolean }>(
        `select has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
                has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth,
                has_function_privilege('service_role', p.oid, 'EXECUTE') as service
         from pg_proc p where p.proname = $1`,
        [fn],
      );
      expect(rows[0], fn).toEqual({ anon: false, auth: false, service: true });
    }
  });

  it("nowa funkcja utworzona po migracjach nie jest publiczna (domyślne uprawnienia)", async () => {
    await db.exec("create function public.probe_new_fn() returns int language sql as 'select 1'");
    const { rows } = await db.query<{ ok: boolean }>(
      "select has_function_privilege('anon', 'public.probe_new_fn()', 'EXECUTE') as ok",
    );
    expect(rows[0].ok).toBe(false);
  });
});
