import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;
let conv: string;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
  conv = (await db.query<{ id: string }>("select public.get_or_create_conversation($1, $2) as id", [f.tutorId, f.parentId])).rows[0].id;
});

const post = (sender: string) => db.query("select public.post_message($1, $2, 'Dzień dobry', false)", [conv, sender]);
const rows = async (user: string, sql: string, params: unknown[] = []) =>
  as(db, "authenticated", user, async (tx) => {
    await tx.query(sql, params);
    return (await tx.query("select blocker_id, blocked_id from public.user_blocks")).rows;
  });

describe("blokowanie w czacie", () => {
  it("blokuje się tylko kogoś, z kim ma się rozmowę; blokadę widzi tylko blokujący", async () => {
    expect(await rows(f.tutorId, "insert into public.user_blocks (blocker_id, blocked_id) values (auth.uid(), $1)", [f.parentId])).toEqual([
      { blocker_id: f.tutorId, blocked_id: f.parentId },
    ]);
    await expect(rows(f.otherParentId, "insert into public.user_blocks (blocker_id, blocked_id) values (auth.uid(), $1)", [f.tutorId])).rejects.toSatisfy(
      (e) => sqlState(e) === "42501",
    );
    await expect(rows(f.parentId, "insert into public.user_blocks (blocker_id, blocked_id) values ($1, auth.uid())", [f.tutorId])).rejects.toSatisfy(
      (e) => sqlState(e) === "42501",
    );
  });

  it("po blokadzie żadna strona nie może pisać; zablokowany jej nie zdejmie, blokujący tak", async () => {
    await post(f.parentId);
    await db.query("insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)", [f.tutorId, f.parentId]);
    await expect(post(f.parentId)).rejects.toThrow(/blocked/);
    await expect(post(f.tutorId)).rejects.toThrow(/blocked/);

    expect(await rows(f.parentId, "delete from public.user_blocks")).toEqual([]);
    expect((await db.query("select 1 from public.user_blocks")).rows).toHaveLength(1);
    expect(await rows(f.tutorId, "delete from public.user_blocks where blocked_id = $1", [f.parentId])).toEqual([]);

    await db.query("delete from public.user_blocks");
    await post(f.parentId);
  });
});

describe("ulubieni korepetytorzy", () => {
  it("każdy dodaje i widzi tylko swoją listę", async () => {
    const own = await as(db, "authenticated", f.parentId, async (tx) => {
      await tx.query("insert into public.favorite_tutors (user_id, tutor_id) values (auth.uid(), $1)", [f.tutorId]);
      return (await tx.query("select tutor_id from public.favorite_tutors")).rows;
    });
    expect(own).toEqual([{ tutor_id: f.tutorId }]);

    await expect(
      as(db, "authenticated", f.parentId, (tx) => tx.query("insert into public.favorite_tutors (user_id, tutor_id) values ($1, $2)", [f.otherParentId, f.tutorId])),
    ).rejects.toSatisfy((e) => sqlState(e) === "42501");

    await db.query("insert into public.favorite_tutors (user_id, tutor_id) values ($1, $2)", [f.otherParentId, f.tutorId]);
    const seen = await as(db, "authenticated", f.parentId, async (tx) => (await tx.query("select user_id from public.favorite_tutors")).rows);
    expect(seen).toEqual([]);
  });
});

describe("ustawienia powiadomień", () => {
  it("użytkownik zapisuje swoje ustawienia; tylko obiekt JSON", async () => {
    const saved = await as(db, "authenticated", f.parentId, async (tx) => {
      await tx.query(`update public.profiles set notification_prefs = '{"messages": {"push": false}}' where id = auth.uid()`);
      return (await tx.query<{ notification_prefs: unknown }>("select notification_prefs from public.profiles where id = auth.uid()")).rows[0];
    });
    expect(saved.notification_prefs).toEqual({ messages: { push: false } });
    await expect(
      as(db, "authenticated", f.parentId, (tx) => tx.query(`update public.profiles set notification_prefs = '[1]' where id = auth.uid()`)),
    ).rejects.toSatisfy((e) => sqlState(e) === "23514");
  });
});
