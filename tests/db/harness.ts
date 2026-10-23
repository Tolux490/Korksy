import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const root = path.resolve(__dirname, "../..");
const migrationsDir = path.join(root, "supabase/migrations");

/** Świeża baza w pamięci: atrapa Supabase + wszystkie migracje po kolei. */
export async function createDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { btree_gist } });
  await db.exec(readFileSync(path.join(__dirname, "supabase-stub.sql"), "utf8"));
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(path.join(migrationsDir, file), "utf8"));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  return db;
}

type Role = "anon" | "authenticated" | "service_role";

/** Uruchamia fn jako dany użytkownik (rola + auth.uid()), w transakcji wycofywanej na końcu. */
export async function as<T>(
  db: PGlite,
  role: Role,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  let result!: T;
  let failure: unknown;
  await db
    .transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      await tx.exec(`set local role ${role}`);
      try {
        result = await fn(tx);
      } catch (error) {
        failure = error;
      }
      await tx.rollback();
    })
    .catch(() => {});
  if (failure) throw failure;
  return result;
}

export async function createUser(
  db: PGlite,
  opts: { email: string; fullName: string; role?: string; appRole?: string },
): Promise<string> {
  const userMeta = { full_name: opts.fullName, ...(opts.role ? { role: opts.role } : {}) };
  const appMeta = opts.appRole ? { role: opts.appRole } : {};
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3) returning id",
    [opts.email, userMeta, appMeta],
  );
  return rows[0].id;
}

export interface Fixture {
  tutorId: string;
  otherTutorId: string;
  parentId: string;
  otherParentId: string;
  childId: string;
  siblingId: string;
  otherChildId: string;
  minorUserId: string;
  bookingId: string;
}

/** Korepetytorzy, rodzice, dzieci i jedna rezerwacja — jako superuser (jak serwer). */
export async function seedFixture(db: PGlite): Promise<Fixture> {
  const tutorId = await createUser(db, { email: "t1@test.pl", fullName: "Anna Kowalska", role: "tutor" });
  const otherTutorId = await createUser(db, { email: "t2@test.pl", fullName: "Jan Nowak", role: "tutor" });
  const parentId = await createUser(db, { email: "p1@test.pl", fullName: "Ewa Rodzic", role: "parent" });
  const otherParentId = await createUser(db, { email: "p2@test.pl", fullName: "Adam Inny", role: "parent" });
  const minorUserId = await createUser(db, {
    email: "kid@test.pl",
    fullName: "Kasia",
    appRole: "student_minor",
  });

  await db.query("update public.tutors set status = 'active', payouts_enabled = true where id = $1", [tutorId]);

  const insertStudent = async (parent: string, name: string, userId: string | null = null) => {
    const { rows } = await db.query<{ id: string }>(
      "insert into public.students (parent_id, user_id, first_name, level) values ($1, $2, $3, 'liceum') returning id",
      [parent, userId, name],
    );
    return rows[0].id;
  };
  const childId = await insertStudent(parentId, "Kasia", minorUserId);
  const siblingId = await insertStudent(parentId, "Tomek");
  const otherChildId = await insertStudent(otherParentId, "Ola");

  await db.query("insert into public.tutor_students (tutor_id, student_id) values ($1, $2), ($1, $3)", [
    tutorId,
    childId,
    siblingId,
  ]);

  const { rows } = await db.query<{ id: string }>(
    `insert into public.bookings (payer_id, tutor_id, student_id, type, duration_min, mode, total_amount)
     values ($1, $2, $3, 'single', 60, 'online', 8000) returning id`,
    [parentId, tutorId, childId],
  );

  return {
    tutorId,
    otherTutorId,
    parentId,
    otherParentId,
    childId,
    siblingId,
    otherChildId,
    minorUserId,
    bookingId: rows[0].id,
  };
}

export async function insertLesson(
  db: PGlite | Transaction,
  f: Pick<Fixture, "bookingId" | "tutorId" | "childId">,
  opts: { start: string; end: string; status?: string; studentId?: string },
): Promise<string> {
  const status = opts.status ?? "confirmed";
  const { rows } = await db.query<{ id: string }>(
    `insert into public.lessons (booking_id, tutor_id, student_id, starts_at, ends_at, mode, status, hold_expires_at, price)
     values ($1, $2, $3, $4, $5, 'online', $6::public.lesson_status,
             case when $6::public.lesson_status = 'held' then now() + interval '35 minutes' end, 8000)
     returning id`,
    [f.bookingId, f.tutorId, opts.studentId ?? f.childId, opts.start, opts.end, status],
  );
  return rows[0].id;
}

/** Kod SQLSTATE z błędu PGlite. */
export function sqlState(error: unknown): string | undefined {
  return (error as { code?: string })?.code;
}
