import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { normalizeCalendarUrl } from "@/lib/calendar-parse";
import { syncCalendar, syncCalendars } from "@/lib/calendar-sync";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_CALENDARS = 3;
const addSchema = z.object({ url: z.string().max(2000), label: z.string().trim().max(60).default("") });

/** POST /api/v1/tutor/calendars {url, label} — podpięcie kalendarza Google / Apple / Outlook z próbną synchronizacją. */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, addSchema);
  if (isResponse(body)) return body;
  const url = normalizeCalendarUrl(body.url);
  if (!url) return apiError(422, "rejected", "Wklej link zaczynający się od https:// albo webcal://.");
  const label = body.label || new URL(url).hostname.replace(/^www\./, "");

  const db = createAdminClient();
  const { count } = await db.from("tutor_external_calendars").select("id", { count: "exact", head: true }).eq("tutor_id", auth.user.id);
  if ((count ?? 0) >= MAX_CALENDARS) return apiError(422, "rejected", `Możesz podpiąć najwyżej ${MAX_CALENDARS} kalendarze.`);
  const { data: calendar, error } = await db.from("tutor_external_calendars").insert({ tutor_id: auth.user.id, url, label }).select("id, url").single();
  if (error) return apiError(422, "rejected", error.code === "23505" ? "Ten kalendarz jest już podpięty." : "Nie udało się zapisać kalendarza.");

  const result = await syncCalendar(calendar);
  if (!result.ok) {
    await db.from("tutor_external_calendars").delete().eq("id", calendar.id);
    return apiError(422, "rejected", `Nie udało się odczytać kalendarza: ${result.error}`);
  }
  return apiJson({ message: `Kalendarz podpięty. Znaleźliśmy ${result.count} zajętych terminów w najbliższych miesiącach.` });
}

/** PUT /api/v1/tutor/calendars — synchronizacja teraz (normalnie co 15 minut). */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const { synced, failed } = await syncCalendars(auth.user.id);
  return apiJson({ message: failed ? `Zsynchronizowano ${synced}, z błędem ${failed}. Sprawdź link.` : "Kalendarze są aktualne." });
}

/** DELETE /api/v1/tutor/calendars {id} — odłączenie (jego zajętości przestają blokować terminy). */
export async function DELETE(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, z.object({ id: z.uuid() }));
  if (isResponse(body)) return body;
  await createAdminClient().from("tutor_external_calendars").delete().eq("id", body.id).eq("tutor_id", auth.user.id);
  return apiJson({ message: "Kalendarz odłączony." });
}
