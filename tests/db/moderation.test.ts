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

describe("moderacja: zamknięta rozmowa", () => {
  it("po zamknięciu nikt nie pisze, po ponownym otwarciu znowu można", async () => {
    await post(f.parentId);
    await db.query("update public.conversations set closed_at = now(), closed_reason = 'nękanie' where id = $1", [conv]);
    await expect(post(f.parentId)).rejects.toThrow(/conversation_closed/);
    await expect(post(f.tutorId)).rejects.toThrow(/conversation_closed/);
    await db.query("update public.conversations set closed_at = null, closed_reason = null where id = $1", [conv]);
    await post(f.tutorId);
  });

  it("uczestnik nie zamknie ani nie otworzy rozmowy sam i nie oznaczy wiadomości jako usuniętej", async () => {
    await expect(
      as(db, "authenticated", f.parentId, (tx) => tx.query("update public.conversations set closed_at = null where id = $1", [conv])),
    ).rejects.toSatisfy((e) => sqlState(e) === "42501");
    await expect(
      as(db, "authenticated", f.tutorId, (tx) => tx.query("update public.messages set removed_at = now() where conversation_id = $1", [conv])),
    ).rejects.toSatisfy((e) => sqlState(e) === "42501");
  });
});
