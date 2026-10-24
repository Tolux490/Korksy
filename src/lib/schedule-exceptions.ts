import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayInWarsaw } from "@/lib/availability";
import type { Database } from "@/lib/database.types";
import { exceptionSchema, MAX_VACATION_DAYS } from "@/lib/tutor-forms";
import { addDays } from "@/lib/warsaw-time";

/**
 * Urlopy, blokady i dodatkowe godziny (availability_exceptions) — wspólne dla strony i API aplikacji.
 * Urlop to jeden wiersz na dzień; dni już zablokowanych w całości pomijamy (unikalny indeks częściowy w bazie).
 * Klient użytkownika (RLS: tylko własne wiersze).
 */

type Db = SupabaseClient<Database>;
type ExceptionRow = { tutor_id: string; date: string; type: "blocked" | "extra"; start_time: string | null; end_time: string | null };
type Built = { error: string } | { kind: "urlop" | "blokada" | "dodatkowe"; rows: ExceptionRow[] };

/** Wiersze z formularza. replacing: id wierszy, które ta zmiana zastąpi (edycja), żeby ich dni nie liczyły się jako zajęte. */
export async function buildExceptionRows(supabase: Db, tutorId: string, input: unknown, replacing: ReadonlySet<string> = new Set()): Promise<Built> {
  const parsed = exceptionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const x = parsed.data;
  const today = todayInWarsaw();
  if (x.kind !== "urlop") {
    if (x.end <= x.start) return { error: "Koniec musi być po początku." };
    if (x.date < today) return { error: "Data nie może być w przeszłości." };
    return { kind: x.kind, rows: [{ tutor_id: tutorId, date: x.date, type: x.kind === "blokada" ? "blocked" : "extra", start_time: x.start, end_time: x.end }] };
  }
  if (x.to < x.from) return { error: "Koniec urlopu musi być po początku." };
  if (x.from < today) return { error: "Urlop nie może zaczynać się w przeszłości." };
  const dates: string[] = [];
  for (let d = x.from; d <= x.to; d = addDays(d, 1)) dates.push(d);
  if (dates.length > MAX_VACATION_DAYS) return { error: `Urlop może trwać najwyżej ${MAX_VACATION_DAYS} dni naraz.` };
  const { data: existing } = await supabase
    .from("availability_exceptions")
    .select("id, date")
    .eq("tutor_id", tutorId)
    .eq("type", "blocked")
    .is("start_time", null)
    .gte("date", x.from)
    .lte("date", x.to);
  const taken = new Set((existing ?? []).filter((e) => !replacing.has(e.id)).map((e) => e.date));
  return {
    kind: "urlop",
    rows: dates.filter((d) => !taken.has(d)).map((d) => ({ tutor_id: tutorId, date: d, type: "blocked", start_time: null, end_time: null })),
  };
}

/** Nowy urlop / blokada / dodatkowe godziny. */
export async function addException(supabase: Db, tutorId: string, input: unknown): Promise<{ error: string } | { message: string }> {
  const built = await buildExceptionRows(supabase, tutorId, input);
  if ("error" in built) return built;
  if (built.rows.length === 0) return { message: "Te dni są już oznaczone jako urlop." };
  const { error } = await supabase.from("availability_exceptions").insert(built.rows);
  if (error) return { error: "Nie udało się zapisać. Spróbuj ponownie." };
  return { message: built.kind === "urlop" ? `Dodano urlop (${built.rows.length} dni).` : "Zapisano." };
}

/** Zmiana istniejącej pozycji (ids: wszystkie dni urlopu albo jedna blokada): stare wiersze zastępują nowe. */
export async function replaceException(supabase: Db, tutorId: string, ids: string[], input: unknown): Promise<{ error: string; notFound?: boolean } | { message: string }> {
  const { data: old } = await supabase.from("availability_exceptions").select("id, tutor_id, date, type, start_time, end_time").eq("tutor_id", tutorId).in("id", ids);
  if (!old?.length || old.length !== ids.length) return { error: "Nie znaleziono tej zmiany w grafiku.", notFound: true };
  const built = await buildExceptionRows(supabase, tutorId, input, new Set(ids));
  if ("error" in built) return built;
  await supabase.from("availability_exceptions").delete().in("id", ids).eq("tutor_id", tutorId);
  if (built.rows.length) {
    const { error } = await supabase.from("availability_exceptions").insert(built.rows);
    if (error) {
      // przywracamy poprzednią wersję, żeby nic nie zniknęło
      await supabase
        .from("availability_exceptions")
        .insert(old.map((o) => ({ tutor_id: o.tutor_id, date: o.date, type: o.type, start_time: o.start_time, end_time: o.end_time })));
      return { error: "Nie udało się zapisać zmian. Spróbuj ponownie." };
    }
  }
  return { message: "Zapisano zmiany." };
}
