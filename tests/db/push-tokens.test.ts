import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Fixture, seedFixture, sqlState } from "./harness";

let db: PGlite;
let f: Fixture;

beforeAll(async () => {
  db = await createDb();
  f = await seedFixture(db);
});

describe("tokeny powiadomień push", () => {
  it("token należy do jednego konta (zalogowanie innej osoby na telefonie go przenosi)", async () => {
    const token = "ExponentPushToken[abcdefghijklmnop]";
    await db.query("insert into public.push_tokens (token, user_id, platform) values ($1, $2, 'ios')", [token, f.parentId]);
    await db.query(
      "insert into public.push_tokens (token, user_id, platform) values ($1, $2, 'ios') on conflict (token) do update set user_id = excluded.user_id",
      [token, f.tutorId],
    );
    const { rows } = await db.query<{ user_id: string }>("select user_id from public.push_tokens where token = $1", [token]);
    expect(rows).toEqual([{ user_id: f.tutorId }]);
  });

  it("klient nie czyta ani nie zapisuje tokenów (tylko serwer)", async () => {
    for (const sql of ["select * from public.push_tokens", "insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[x1234567890]', auth.uid(), 'ios')"]) {
      await expect(as(db, "authenticated", f.parentId, (tx) => tx.query(sql))).rejects.toSatisfy((e) => sqlState(e) === "42501");
    }
  });
});
