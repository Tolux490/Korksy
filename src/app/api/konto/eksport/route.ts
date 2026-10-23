import { NextResponse } from "next/server";
import { BRAND_NAME } from "@/lib/brand";
import { getCurrentUser } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

type Table = keyof Database["public"]["Tables"];

/**
 * Kopia danych (RODO art. 15 i 20). Kolumna filtra zawęża tabele, w których RLS pokazuje też
 * cudze wiersze (np. publiczne oferty innych korepetytorów); bez filtra wystarcza RLS.
 */
const EXPORT: { table: Table; key: string; by?: string | string[] }[] = [
  { table: "profiles", key: "profil", by: "id" },
  { table: "students", key: "uczniowie", by: ["parent_id", "user_id"] },
  { table: "bookings", key: "rezerwacje", by: ["payer_id", "tutor_id"] },
  { table: "lessons", key: "lekcje" },
  { table: "lesson_notes", key: "notatki_z_lekcji" },
  { table: "payments", key: "platnosci", by: "payer_id" },
  { table: "refunds", key: "zwroty" },
  { table: "wallet_entries", key: "saldo_operacje", by: "payer_id" },
  { table: "package_purchases", key: "pakiety" },
  { table: "disputes", key: "spory" },
  { table: "reviews", key: "opinie", by: ["author_id", "tutor_id"] },
  { table: "conversations", key: "rozmowy" },
  { table: "messages", key: "wiadomosci" },
  { table: "notifications", key: "powiadomienia", by: "user_id" },
  { table: "tutors", key: "profil_korepetytora", by: "id" },
  { table: "tutor_offerings", key: "oferta", by: "tutor_id" },
  { table: "availability_rules", key: "dostepnosc", by: "tutor_id" },
  { table: "availability_exceptions", key: "dostepnosc_wyjatki", by: "tutor_id" },
  { table: "lesson_private_notes", key: "notatki_prywatne", by: "tutor_id" },
  { table: "invites", key: "zaproszenia", by: "tutor_id" },
  { table: "transfers", key: "wyplaty", by: "tutor_id" },
  { table: "subscriptions", key: "abonament", by: "tutor_id" },
  { table: "verifications", key: "weryfikacja", by: "tutor_id" },
  { table: "tutor_external_calendars", key: "podpiete_kalendarze", by: "tutor_id" },
];

/** GET /api/konto/eksport — wszystkie dane zalogowanego użytkownika w jednym pliku JSON. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await allow("dataExport", user.id))) return NextResponse.json({ error: TOO_MANY }, { status: 429 });

  const supabase = await createClient();
  const data: Record<string, unknown> = {
    eksport: { serwis: BRAND_NAME, utworzono: new Date().toISOString(), konto: user.id, email: user.email, rola: user.role },
  };
  for (const { table, key, by } of EXPORT) {
    let query = supabase.from(table as "profiles").select("*").limit(10_000);
    if (typeof by === "string") query = query.eq(by as "id", user.id);
    else if (by) query = query.or(by.map((column) => `${column}.eq.${user.id}`).join(","));
    const { data: rows, error } = await query;
    // brak uprawnień do tabeli (np. rola bez dostępu) = pusta lista
    data[key] = error ? [] : rows;
  }

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="korki-moje-dane-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
