import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, sqlState } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await createDb();
});

const profile = async (id: string) =>
  (
    await db.query<{ role: string; full_name: string; complete: boolean; marketing_consent: boolean }>(
      "select role, full_name, signup_completed_at is not null as complete, marketing_consent from public.profiles where id = $1",
      [id],
    )
  ).rows[0];

describe("rejestracja przez Google / Apple", () => {
  it("formularz rejestracji: konto od razu kompletne", async () => {
    const id = await createUser(db, { email: "form@test.pl", fullName: "Ewa Formularz", role: "parent" });
    expect((await profile(id)).complete).toBe(true);
  });

  it("logowanie zewnętrzne: bez roli i zgód, imię z metadanych Google", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values ('g@test.pl', $1, $2) returning id",
      [{ name: "Jan Google", email_verified: true }, { provider: "google" }],
    );
    expect(await profile(rows[0].id)).toMatchObject({ role: "parent", full_name: "Jan Google", complete: false });
  });

  it("dokończenie jako korepetytor tworzy profil korepetytora; drugi raz się nie da", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values ('t@test.pl', $1, $2) returning id",
      [{ name: "Ola Nauczycielka" }, { provider: "google" }],
    );
    const id = rows[0].id;
    await db.query("select public.complete_signup($1, 'tutor', 'Ola Nauczycielka', true)", [id]);
    expect(await profile(id)).toMatchObject({ role: "tutor", complete: true, marketing_consent: true });
    expect((await db.query("select 1 from public.tutors where id = $1", [id])).rows).toHaveLength(1);
    await expect(db.query("select public.complete_signup($1, 'parent', 'Ola', false)", [id])).rejects.toThrow(/already_completed/);
  });

  it("uczeń 18+ dostaje własny profil ucznia; admin i konto dziecka niedozwolone", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values ('s@test.pl', '{}', $1) returning id",
      [{ provider: "apple" }],
    );
    const id = rows[0].id;
    await expect(db.query("select public.complete_signup($1, 'admin', 'Hacker', false)", [id])).rejects.toThrow(/invalid_role/);
    await expect(db.query("select public.complete_signup($1, 'adult_student', ' ', false)", [id])).rejects.toThrow(/invalid_name/);
    await db.query("select public.complete_signup($1, 'adult_student', 'Marek Apple', false)", [id]);
    const student = await db.query<{ first_name: string }>("select first_name from public.students where user_id = $1", [id]);
    expect(student.rows[0].first_name).toBe("Marek");
  });

  it("tylko serwer może dokończyć rejestrację", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values ('x@test.pl', '{}', $1) returning id",
      [{ provider: "google" }],
    );
    await expect(
      as(db, "authenticated", rows[0].id, (tx) => tx.query("select public.complete_signup($1, 'tutor', 'Ktoś Inny', false)", [rows[0].id])),
    ).rejects.toSatisfy((e) => sqlState(e) === "42501");
  });
});
