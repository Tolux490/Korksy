import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { ScheduleData } from "@/lib/api-types";
import { todayInWarsaw } from "@/lib/availability";
import { overlapsExisting } from "@/lib/onboarding";
import { formatLessonTime } from "@/lib/time";
import { addException, replaceException } from "@/lib/schedule-exceptions";
import { ruleSchema } from "@/lib/tutor-forms";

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

  const result = await addException(auth.supabase, auth.user.id, body);
  return "error" in result ? fail(result.error) : apiJson(result);
}

const updateSchema = z.union([
  z.object({ ruleId: z.uuid(), weekday: z.number(), start: z.string(), end: z.string() }),
  z.object({
    exceptionIds: z.array(z.uuid()).min(1).max(100),
    kind: z.string(),
    from: z.string().optional(),
    to: z.string().optional(),
    date: z.string().optional(),
    start: z.string().optional(),
    end: z.string().optional(),
  }),
]);

/**
 * PUT /api/v1/tutor/schedule — zmiana przedziału godzin pracy {ruleId, weekday, start, end} (bez nachodzenia na inne)
 * albo urlopu / blokady / dodatkowych godzin {exceptionIds, kind, ...jak w POST}: stare dni zastępują nowe.
 */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, updateSchema);
  if (isResponse(body)) return body;
  const fail = (message: string) => apiError(422, "rejected", message);

  if ("exceptionIds" in body) {
    const result = await replaceException(auth.supabase, auth.user.id, body.exceptionIds, body);
    if ("error" in result) return result.notFound ? apiError(404, "not_found", result.error) : fail(result.error);
    return apiJson(result);
  }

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
