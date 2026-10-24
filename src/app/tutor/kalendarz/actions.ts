"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { StepState } from "@/app/onboarding/tutor/actions";
import { normalizeCalendarUrl } from "@/lib/calendar-parse";
import { syncCalendar, syncCalendars } from "@/lib/calendar-sync";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { addException as addExceptionRows, replaceException } from "@/lib/schedule-exceptions";

export async function addException(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const result = await addExceptionRows(await createClient(), user.id, Object.fromEntries(formData));
  if ("error" in result) return { error: result.error };
  revalidatePath("/tutor/kalendarz");
  return result;
}

/** Zmiana urlopu / blokady / dodatkowych godzin (pole ids: wszystkie dni tej pozycji). */
export async function updateException(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const ids = z.array(z.uuid()).min(1).max(100).safeParse(String(formData.get("ids") ?? "").split(","));
  if (!ids.success) return { error: "Nie znaleziono tej zmiany w grafiku." };
  const result = await replaceException(await createClient(), user.id, ids.data, Object.fromEntries(formData));
  if ("error" in result) return { error: result.error };
  revalidatePath("/tutor/kalendarz");
  return result;
}

export async function deleteExceptions(formData: FormData) {
  const user = await requireRole(["tutor"]);
  const ids = z.array(z.uuid()).min(1).parse(String(formData.get("ids")).split(","));
  const supabase = await createClient();
  await supabase.from("availability_exceptions").delete().in("id", ids).eq("tutor_id", user.id);
  revalidatePath("/tutor/kalendarz");
}

/** Nowy adres kalendarza iCal — stary przestaje działać (np. gdy wyciekł). */
export async function regenerateIcalToken() {
  const user = await requireRole(["tutor"]);
  // ical_token nie ma grantu kolumnowego dla użytkownika — zmienia go tylko serwer
  await createAdminClient().from("tutors").update({ ical_token: crypto.randomUUID() }).eq("id", user.id);
  revalidatePath("/tutor/kalendarz");
}

const MAX_CALENDARS = 3;

/**
 * Podpięcie prywatnego linku iCal (Google, Apple, Outlook). Od razu próbna synchronizacja:
 * zły link wraca z komunikatem i nie zostaje zapisany.
 */
export async function addExternalCalendar(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const url = normalizeCalendarUrl(String(formData.get("url") ?? ""));
  if (!url) return { error: "Wklej link zaczynający się od https:// albo webcal://." };
  const label = z.string().trim().max(60).catch("").parse(formData.get("label")) || new URL(url).hostname.replace(/^www\./, "");

  const db = createAdminClient();
  const { count } = await db.from("tutor_external_calendars").select("id", { count: "exact", head: true }).eq("tutor_id", user.id);
  if ((count ?? 0) >= MAX_CALENDARS) return { error: `Możesz podpiąć najwyżej ${MAX_CALENDARS} kalendarze.` };

  const { data: calendar, error } = await db
    .from("tutor_external_calendars")
    .insert({ tutor_id: user.id, url, label })
    .select("id, url")
    .single();
  if (error) return { error: error.code === "23505" ? "Ten kalendarz jest już podpięty." : "Nie udało się zapisać kalendarza." };

  const result = await syncCalendar(calendar);
  if (!result.ok) {
    await db.from("tutor_external_calendars").delete().eq("id", calendar.id);
    return { error: `Nie udało się odczytać kalendarza: ${result.error}` };
  }
  revalidatePath("/tutor/kalendarz");
  return { message: `Kalendarz podpięty. Znaleźliśmy ${result.count} zajętych terminów w najbliższych miesiącach.` };
}

export async function removeExternalCalendar(formData: FormData) {
  const user = await requireRole(["tutor"]);
  const id = z.uuid().parse(formData.get("calendarId"));
  // zajętości znikają razem z kalendarzem (on delete cascade)
  await createAdminClient().from("tutor_external_calendars").delete().eq("id", id).eq("tutor_id", user.id);
  revalidatePath("/tutor/kalendarz");
}

export async function syncExternalCalendarsNow(): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const { synced, failed } = await syncCalendars(user.id);
  revalidatePath("/tutor/kalendarz");
  return failed ? { error: `Nie udało się odczytać ${failed} z ${synced + failed} kalendarzy. Sprawdź link.` } : { message: "Zsynchronizowano." };
}
