import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, sqlState } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await createDb();
});

const signUp = async (email: string, role: string, interests: unknown) => {
  const { rows } = await db.query<{ id: string }>("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [
    email,
    { full_name: "Ewa Test", role, interests },
  ]);
  return rows[0].id;
};
const slugs = async (id: string) =>
  (
    await db.query<{ slug: string }>(
      "select s.slug from public.profiles p cross join unnest(p.interest_subject_ids) as i(id) join public.subjects s on s.id = i.id where p.id = $1 order by s.popularity desc",
      [id],
    )
  ).rows.map((r) => r.slug);

describe("przedmioty, które interesują użytkownika", () => {
  it("najpopularniejsze przedmioty na początku listy", async () => {
    const { rows } = await db.query<{ slug: string }>("select slug from public.subjects order by popularity desc, id limit 2");
    expect(rows.map((r) => r.slug)).toEqual(["matematyka", "angielski"]);
  });

  it("rejestracja zapisuje wybrane przedmioty (nieznane slugi pomija)", async () => {
    const id = await signUp("r@test.pl", "parent", ["angielski", "matematyka", "nie-ma-takiego"]);
    expect(await slugs(id)).toEqual(["matematyka", "angielski"]);
  });

  it("korepetytor i rejestracja bez wyboru: pusta lista; zła wartość nie psuje rejestracji", async () => {
    expect(await slugs(await signUp("k@test.pl", "tutor", ["matematyka"]))).toEqual([]);
    expect(await slugs(await signUp("u@test.pl", "adult_student", "matematyka"))).toEqual([]);
    expect(await slugs(await createUser(db, { email: "b@test.pl", fullName: "Bez Wyboru", role: "parent" }))).toEqual([]);
  });

  it("użytkownik zmienia tylko swoją listę", async () => {
    const me = await signUp("me@test.pl", "parent", ["fizyka"]);
    const other = await signUp("other@test.pl", "parent", ["fizyka"]);
    // as() wycofuje transakcję, więc sprawdzamy w środku
    const set = "update public.profiles set interest_subject_ids = (select array_agg(id) from public.subjects where slug = 'chemia') where id = $1";
    const changed = await as(db, "authenticated", me, async (tx) => [(await tx.query(set, [me])).affectedRows, (await tx.query(set, [other])).affectedRows]);
    expect(changed).toEqual([1, 0]);
    await expect(
      as(db, "authenticated", me, (tx) => tx.query("update public.profiles set interest_subject_ids = array_fill(1::smallint, array[21]) where id = $1", [me])),
    ).rejects.toSatisfy((e) => sqlState(e) === "23514");
  });
});
