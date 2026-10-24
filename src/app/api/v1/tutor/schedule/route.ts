import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { ScheduleData } from "@/lib/api-types";
import { todayInWarsaw } from "@/lib/availability";
import { overlapsExisting } from "@/lib/onboarding";
import { formatLessonTime } from "@/lib/time";
import { exceptionSchema, MAX_VACATION_DAYS, ruleSchema } from "@/lib/tutor-forms";
import { addDays } from "@/lib/warsaw-time";

/** GET /api/v1/tutor/schedule — godziny pracy, nadchodzące urlopy i blokady, podpięte kalendarze. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const [{ data: rules }, { data: exceptions }, { data: calendars }] = await Promise.all([
    auth.supabase.from("availability_rules").select("id, weekday, start_time, end_time").eq("tutor_id", auth.user.id).order("weekday").order("start_time"),
    auth.supabase
      .from("availability_exceptions")
      .select("id, date, type, start_time, end_time")
      .eq("tutor_id", auth.user.id)
      .gte("date", todayInWarsaw())
      .order("date")
      .order("start_time"),
    auth.supabase.from("tutor_external_calendars").select("id, label, last_synced_at, last_error, busy_count").eq("tutor_id", auth.user.id).order("created_at"),
  ]);
  return apiJson<ScheduleData>({
    rules: (rules ?? []).map((r) => ({ id: r.id, weekday: r.weekday, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5) })),
    exceptions: (exceptions ?? []).map((e) => ({ id: e.id, date: e.date, type: e.type, start: e.start_time?.slice(0, 5) ?? null, end: e.end_time?.slice(0, 5) ?? null })),
    calendars: (calendars ?? []).map((c) => ({
      id: c.id,
      label: c.label,
      lastSynced: c.last_synced_at ? formatLessonTime(c.last_synced_at) : null,
      lastError: c.last_error,
      busyCount: c.busy_count,
    })),
  });
}

const addSchema = z.union([
  z.object({ add: z.literal("rule"), weekday: z.number(), start: z.string(), end: z.string() }),
  z.object({ add: z.literal("exception"), kind: z.string(), from: z.string().optional(), to: z.string().optional(), date: z.string().optional(), start: z.string().optional(), end: z.string().optional() }),
]);

/**
 * POST /api/v1/tutor/schedule — nowy przedział godzin pracy ({add: "rule"}) albo urlop / blokada / dodatkowe godziny
 * ({add: "exception", kind: "urlop" | "blokada" | "dodatkowe"}); zasady jak w kreatorze i kalendarzu na stronie.
 */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, addSchema);
  if (isResponse(body)) return body;
  const fail = (message: string) => apiError(422, "rejected", message);

  if (body.add === "rule") {
    const parsed = ruleSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { data: rules } = await auth.supabase.from("availability_rules").select("weekday, start_time, end_time").eq("tutor_id", auth.user.id);
    if (overlapsExisting(rules ?? [], parsed.data)) return fail("Ten przedział nachodzi na inny w tym samym dniu.");
    const { error } = await auth.supabase
      .from("availability_rules")
      .insert({ tutor_id: auth.user.id, weekday: parsed.data.weekday, start_time: parsed.data.start, end_time: parsed.data.end });
    return error ? fail("Nie udało się dodać przedziału.") : apiJson({ message: "Dodano godziny pracy." });
  }

  const parsed = exceptionSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const x = parsed.data;
  const today = todayInWarsaw();
  type Row = { tutor_id: string; date: string; type: "blocked" | "extra"; start_time: string | null; end_time: string | null };
  let rows: Row[];
  if (x.kind === "urlop") {
    if (x.to < x.from) return fail("Koniec urlopu musi być po początku.");
    if (x.from < today) return fail("Urlop nie może zaczynać się w przeszłości.");
    const dates: string[] = [];
    for (let d = x.from; d <= x.to; d = addDays(d, 1)) dates.push(d);
    if (dates.length > MAX_VACATION_DAYS) return fail(`Urlop może trwać najwyżej ${MAX_VACATION_DAYS} dni naraz.`);
    // dni już zablokowanych w całości pomijamy (unikalny indeks częściowy w bazie)
    const { data: existing } = await auth.supabase
      .from("availability_exceptions")
      .select("date")
      .eq("tutor_id", auth.user.id)
      .eq("type", "blocked")
      .is("start_time", null)
      .gte("date", x.from)
      .lte("date", x.to);
    const taken = new Set((existing ?? []).map((e) => e.date));
    rows = dates.filter((d) => !taken.has(d)).map((d) => ({ tutor_id: auth.user.id, date: d, type: "blocked", start_time: null, end_time: null }));
    if (rows.length === 0) return apiJson({ message: "Te dni są już oznaczone jako urlop." });
  } else {
    if (x.end <= x.start) return fail("Koniec musi być po początku.");
    if (x.date < today) return fail("Data nie może być w przeszłości.");
    rows = [{ tutor_id: auth.user.id, date: x.date, type: x.kind === "blokada" ? "blocked" : "extra", start_time: x.start, end_time: x.end }];
  }
  const { error } = await auth.supabase.from("availability_exceptions").insert(rows);
  if (error) return fail("Nie udało się zapisać. Spróbuj ponownie.");
  return apiJson({ message: x.kind === "urlop" ? `Dodano urlop (${rows.length} dni).` : "Zapisano." });
}

const updateRuleSchema = z.object({ ruleId: z.uuid(), weekday: z.number(), start: z.string(), end: z.string() });

/** PUT /api/v1/tutor/schedule {ruleId, weekday, start, end} — zmiana przedziału godzin pracy (bez nachodzenia na inne). */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, updateRuleSchema);
  if (isResponse(body)) return body;
  const fail = (message: string) => apiError(422, "rejected", message);
  const parsed = ruleSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { data: rules } = await auth.supabase.from("availability_rules").select("id, weekday, start_time, end_time").eq("tutor_id", auth.user.id);
  if (!rules?.some((r) => r.id === body.ruleId)) return apiError(404, "not_found", "Nie znaleziono przedziału.");
  if (overlapsExisting(rules.filter((r) => r.id !== body.ruleId), parsed.data)) return fail("Ten przedział nachodzi na inny w tym samym dniu.");
  const { error } = await auth.supabase
    .from("availability_rules")
    .update({ weekday: parsed.data.weekday, start_time: parsed.data.start, end_time: parsed.data.end })
    .eq("id", body.ruleId)
    .eq("tutor_id", auth.user.id);
  return error ? fail("Nie udało się zapisać zmian.") : apiJson({ message: "Zapisano godziny pracy." });
}

const deleteSchema = z.object({ ruleId: z.uuid().optional(), exceptionIds: z.array(z.uuid()).max(100).optional() });

/** DELETE /api/v1/tutor/schedule {ruleId} albo {exceptionIds} — usunięcie (RLS: tylko własne). */
export async function DELETE(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, deleteSchema);
  if (isResponse(body)) return body;
  if (body.ruleId) await auth.supabase.from("availability_rules").delete().eq("id", body.ruleId).eq("tutor_id", auth.user.id);
  if (body.exceptionIds?.length) await auth.supabase.from("availability_exceptions").delete().in("id", body.exceptionIds).eq("tutor_id", auth.user.id);
  return apiJson({ message: "Usunięto." });
}
