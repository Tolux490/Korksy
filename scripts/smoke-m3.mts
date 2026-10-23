/**
 * Test dymny M3 na prawdziwym Supabase:
 *  - 10 równoległych prób zajęcia tego samego terminu → dokładnie jedna udana (lessons_no_overlap),
 *  - zajęty termin znika z wolnych slotów (slot_inputs + algorytm),
 *  - endpoint /api/tutors/[slug]/slots działa (jeśli serwer dev jest uruchomiony).
 *
 *   npx tsx scripts/smoke-m3.mts
 *
 * Tworzy tymczasowe konta smoke-*@korkuj.test i na końcu je usuwa.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../src/lib/database.types.ts";
import { generateSlots, type SlotInputs } from "../src/lib/slots";
import { addDays, toWarsaw, warsawToUtc } from "../src/lib/warsaw-time";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures += 1;
}

async function user(fullName: string, role: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email: `smoke-${role}-${Date.now()}@korkuj.test`,
    password: `Smoke-${crypto.randomUUID()}`,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });
  if (error || !data.user) throw error;
  return data.user.id;
}

const tutorId = await user("Smoke Kalendarz", "tutor");
const parentId = await user("Smoke Rodzic", "parent");

try {
  // aktywny korepetytor z grafikiem na każdy dzień 16:00–18:00
  await admin.from("tutors").update({ status: "active", city: "Warszawa", min_notice_h: 0 }).eq("id", tutorId);
  await admin.from("availability_rules").insert(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ tutor_id: tutorId, weekday, start_time: "16:00", end_time: "18:00" })),
  );
  const { data: tutor } = await admin.from("tutors").select("slug").eq("id", tutorId).single();
  const { data: student } = await admin
    .from("students")
    .insert({ parent_id: parentId, first_name: "Test", level: "liceum" })
    .select("id")
    .single();
  const { data: booking } = await admin
    .from("bookings")
    .insert({ payer_id: parentId, tutor_id: tutorId, student_id: student!.id, type: "single", duration_min: 60, mode: "online", total_amount: 8000 })
    .select("id")
    .single();

  // termin: pojutrze 16:00 czasu polskiego
  const date = addDays(toWarsaw(new Date()).date, 2);
  const start = warsawToUtc(date, 16 * 60)!;
  const end = new Date(start.getTime() + 3_600_000);

  // 10 równoległych zapytań HTTP = 10 osobnych transakcji w Postgresie
  const attempts = await Promise.all(
    Array.from({ length: 10 }, () =>
      admin.from("lessons").insert({
        booking_id: booking!.id,
        tutor_id: tutorId,
        student_id: student!.id,
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        mode: "online",
        status: "held",
        hold_expires_at: new Date(Date.now() + 35 * 60_000).toISOString(),
        price: 8000,
      }),
    ),
  );
  const ok = attempts.filter((a) => !a.error).length;
  const conflicts = attempts.filter((a) => a.error?.code === "23P01").length;
  check(`10 równoległych rezerwacji tego samego terminu → ${ok} udana, ${conflicts} odrzuconych przez constraint`, ok === 1 && conflicts === 9, attempts.map((a) => a.error?.code ?? "ok"));

  // nachodzący (a nie identyczny) termin też jest odrzucony
  const overlap = await admin.from("lessons").insert({
    booking_id: booking!.id,
    tutor_id: tutorId,
    student_id: student!.id,
    starts_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
    ends_at: new Date(end.getTime() + 30 * 60_000).toISOString(),
    mode: "online",
    status: "confirmed",
    price: 8000,
  });
  check("nachodzący termin (16:30–17:30) odrzucony", overlap.error?.code === "23P01", overlap.error);

  // zajęty termin znika z wolnych slotów
  const guest = createClient<Database>(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data: inputs } = await guest.rpc("slot_inputs", {
    p_tutor_id: tutorId,
    p_from: warsawToUtc(date, 0)!.toISOString(),
    p_to: warsawToUtc(addDays(date, 1), 0)!.toISOString(),
  });
  const [day] = generateSlots(inputs as unknown as SlotInputs, { durationMin: 60, fromDate: date, toDate: date, now: new Date() });
  const free = day.slots.map((iso) => toWarsaw(new Date(iso)).time);
  check(`wolne sloty ${date}: [${free.join(", ")}] — bez 16:00 i 16:30`, !free.includes("16:00") && !free.includes("16:30") && free.includes("17:00"), free);

  // endpoint aplikacji (opcjonalnie, gdy działa npm run dev)
  const res = await fetch(`http://localhost:3000/api/tutors/${tutor!.slug}/slots?duration=60&from=${date}&days=1`).catch(() => null);
  if (res) {
    const body = (await res.json()) as { days: { slots: string[] }[] };
    const apiFree = body.days[0]?.slots.map((iso) => toWarsaw(new Date(iso)).time) ?? [];
    check(`API /api/tutors/${tutor!.slug}/slots zwraca to samo`, JSON.stringify(apiFree) === JSON.stringify(free), apiFree);
  } else {
    console.log("- API: serwer dev nie działa, pomijam");
  }
} finally {
  await admin.from("lessons").delete().eq("tutor_id", tutorId);
  await admin.from("bookings").delete().eq("tutor_id", tutorId);
  await admin.auth.admin.deleteUser(tutorId);
  await admin.auth.admin.deleteUser(parentId);
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
