import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, createUser } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await createDb();
});

describe("migracje", () => {
  it("włączają RLS na każdej tabeli w public", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("wgrywają 11 przedmiotów i konfigurację prowizji", async () => {
    const subjects = await db.query<{ n: number }>("select count(*)::int as n from public.subjects");
    expect(subjects.rows[0].n).toBe(11);
    const fees = await db.query<{ value: { free_marketplace: { rate_bps: number } } }>(
      "select value from public.settings where key = 'fees'",
    );
    expect(fees.rows[0].value.free_marketplace.rate_bps).toBe(1500);
  });
});

describe("rejestracja (handle_new_user)", () => {
  it("rodzic: profil z rolą parent, bez wierszy dodatkowych", async () => {
    const id = await createUser(db, { email: "r@x.pl", fullName: "Ewa Rodzic", role: "parent" });
    const { rows } = await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]);
    expect(rows[0].role).toBe("parent");
  });

  it("korepetytor: wiersz tutors w statusie draft, slug i nazwa publiczna", async () => {
    const id = await createUser(db, { email: "k@x.pl", fullName: "Łucja Żak-Nowak", role: "tutor" });
    const { rows } = await db.query<{ slug: string; display_name: string; status: string }>(
      "select slug, display_name, status from public.tutors where id = $1",
      [id],
    );
    expect(rows[0]).toEqual({ slug: "lucja-z", display_name: "Łucja Ż.", status: "draft" });

    // drugi o tym samym imieniu dostaje unikalny slug
    const id2 = await createUser(db, { email: "k2@x.pl", fullName: "Łucja Żukowska", role: "tutor" });
    const second = await db.query<{ slug: string }>("select slug from public.tutors where id = $1", [id2]);
    expect(second.rows[0].slug).toMatch(/^lucja-z-[0-9a-f]{4}$/);
  });

  it("zmiana imienia w profilu aktualizuje nazwę publiczną korepetytora", async () => {
    const id = await createUser(db, { email: "k3@x.pl", fullName: "Piotr Wiśniewski", role: "tutor" });
    await db.query("update public.profiles set full_name = 'Piotr Adam Zieliński' where id = $1", [id]);
    const { rows } = await db.query<{ display_name: string }>(
      "select display_name from public.tutors where id = $1",
      [id],
    );
    expect(rows[0].display_name).toBe("Piotr Z.");
  });

  it("uczeń dorosły: dostaje własny profil ucznia jako płacący", async () => {
    const id = await createUser(db, { email: "s@x.pl", fullName: "Marek Student", role: "adult_student" });
    const { rows } = await db.query<{ parent_id: string; user_id: string; first_name: string; level: string }>(
      "select parent_id, user_id, first_name, level from public.students where user_id = $1",
      [id],
    );
    expect(rows[0]).toEqual({ parent_id: id, user_id: id, first_name: "Marek", level: "dorosli" });
  });

  it("nie pozwala nadać sobie roli admin ani student_minor przez user_metadata", async () => {
    for (const role of ["admin", "student_minor"]) {
      const id = await createUser(db, { email: `${role}@x.pl`, fullName: "Haker", role });
      const { rows } = await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]);
      expect(rows[0].role).toBe("parent");
    }
  });

  it("rola z app_metadata dopisanego UPDATE-em po utworzeniu (jak robi GoTrue createUser)", async () => {
    const id = await createUser(db, { email: "late-admin@x.pl", fullName: "Admin Późny" });
    await db.query(
      `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'::jsonb where id = $1`,
      [id],
    );
    const { rows } = await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]);
    expect(rows[0].role).toBe("admin");

    const kid = await createUser(db, { email: "late-kid@x.pl", fullName: "Kasia" });
    await db.query(
      `update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role": "student_minor"}'::jsonb where id = $1`,
      [kid],
    );
    const kidRole = await db.query<{ role: string }>("select role from public.profiles where id = $1", [kid]);
    expect(kidRole.rows[0].role).toBe("student_minor");
  });

  it("zmiana user_metadata przez użytkownika nie zmienia roli", async () => {
    const id = await createUser(db, { email: "sneaky@x.pl", fullName: "Sprytny", role: "parent" });
    await db.query(
      `update auth.users set raw_user_meta_data = raw_user_meta_data || '{"role": "admin"}'::jsonb where id = $1`,
      [id],
    );
    const { rows } = await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]);
    expect(rows[0].role).toBe("parent");
  });

  it("rolę admin nadaje app_metadata (tylko serwer)", async () => {
    const id = await createUser(db, { email: "prawdziwy-admin@x.pl", fullName: "Admin", appRole: "admin" });
    const { rows } = await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]);
    expect(rows[0].role).toBe("admin");
  });
});
