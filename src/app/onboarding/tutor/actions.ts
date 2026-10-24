"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { findCity, findDistrict } from "@/lib/geo";
import { overlapsExisting } from "@/lib/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getOwnTutor } from "@/lib/tutor-self";
import {
  aboutSchema,
  calendarSettingsSchema,
  locationSchema,
  offeringSchema,
  offeringUpdateSchema,
  publishSchema,
  ruleSchema,
} from "@/lib/tutor-forms";

export interface StepState extends FormState {
  fieldErrors?: Record<string, string>;
}

function refresh() {
  revalidatePath("/onboarding/tutor", "layout");
  revalidatePath("/tutor", "layout");
}

function fieldErrors(error: z.ZodError): StepState {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { error: "Popraw zaznaczone pola.", fieldErrors: errors };
}

// ---------------------------------------------------------------------------
// Krok 1: dane
// ---------------------------------------------------------------------------

const basicsSchema = z.object({
  fullName: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v.split(/\s+/).length >= 2, { error: "Podaj imię i nazwisko." }),
  phone: z
    .string()
    .trim()
    .max(32)
    .refine((v) => v === "" || v.replace(/\D/g, "").length >= 9, { error: "Numer telefonu wygląda na niepełny." }),
  city: z.string().refine((v) => !!findCity(v), { error: "Wybierz miasto z listy." }),
  district: z.string().optional(),
});

export async function saveBasics(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = basicsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);

  const city = findCity(parsed.data.city)!;
  const district = findDistrict(city, parsed.data.district);
  const point = district ?? city;
  const supabase = await createClient();

  const [p, t] = await Promise.all([
    supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName, phone: parsed.data.phone || null, city: city.name })
      .eq("id", user.id),
    supabase
      .from("tutors")
      .update({ city: city.name, district: district?.name ?? null, lat: point.lat, lng: point.lng })
      .eq("id", user.id),
  ]);
  if (p.error || t.error) return { error: "Nie udało się zapisać. Spróbuj ponownie." };

  refresh();
  redirect("/onboarding/tutor/2");
}

/** Zapisuje adres zdjęcia wgranego z przeglądarki do Supabase Storage (folder = id korepetytora). */
export async function savePhoto(photoUrl: string | null): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const prefix = `${publicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/tutor-photos/${user.id}/`;
  if (photoUrl !== null && !photoUrl.startsWith(prefix)) return { error: "Nieprawidłowy plik zdjęcia." };

  const supabase = await createClient();
  const { error } = await supabase.from("tutors").update({ photo_url: photoUrl }).eq("id", user.id);
  if (error) return { error: "Nie udało się zapisać zdjęcia." };

  // sprzątanie poprzednich zdjęć z folderu
  const { data: files } = await supabase.storage.from("tutor-photos").list(user.id);
  const current = photoUrl?.slice(prefix.length);
  const stale = (files ?? []).map((f) => `${user.id}/${f.name}`).filter((path) => path !== `${user.id}/${current}`);
  if (stale.length) await supabase.storage.from("tutor-photos").remove(stale);

  refresh();
  return { message: photoUrl ? "Zdjęcie zapisane." : "Zdjęcie usunięte." };
}

// ---------------------------------------------------------------------------
// Krok 2: przedmioty i ceny
// ---------------------------------------------------------------------------

export async function addOffering(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = offeringSchema.safeParse({
    ...Object.fromEntries(formData),
    levels: formData.getAll("levels"),
    modes: formData.getAll("modes"),
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  const o = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("tutor_offerings").insert({
    tutor_id: user.id,
    subject_id: o.subjectId,
    levels: o.levels,
    modes: o.modes,
    price_45: o.price45,
    price_60: o.price60,
    price_90: o.price90,
    package4_discount_pct: o.package4,
    package8_discount_pct: o.package8,
  });
  if (error?.code === "23505") return { error: "Ten przedmiot jest już na liście. Kliknij „Zmień” przy nim." };
  if (error) return { error: "Nie udało się dodać przedmiotu." };

  refresh();
  return { message: "Dodano przedmiot." };
}

/** Zmiana poziomów, form, cen i rabatów istniejącego przedmiotu (przedmiot zostaje; zarezerwowane lekcje mają swoją cenę). */
export async function updateOffering(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Nie znaleziono przedmiotu." };
  const parsed = offeringUpdateSchema.safeParse({
    ...Object.fromEntries(formData),
    levels: formData.getAll("levels"),
    modes: formData.getAll("modes"),
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  const o = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("tutor_offerings")
    .update({
      levels: o.levels,
      modes: o.modes,
      price_45: o.price45,
      price_60: o.price60,
      price_90: o.price90,
      package4_discount_pct: o.package4,
      package8_discount_pct: o.package8,
    })
    .eq("id", id.data)
    .eq("tutor_id", user.id);
  if (error) return { error: "Nie udało się zapisać zmian." };

  refresh();
  return { message: "Zapisano zmiany." };
}

export async function deleteOffering(formData: FormData) {
  const user = await requireRole(["tutor"]);
  const supabase = await createClient();
  await supabase
    .from("tutor_offerings")
    .delete()
    .eq("id", z.uuid().parse(formData.get("id")))
    .eq("tutor_id", user.id);
  refresh();
}

export async function saveLocation(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = locationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("tutors")
    .update({ address: parsed.data.address || null, travel_radius_km: parsed.data.travelRadiusKm || null })
    .eq("id", user.id);
  if (error) return { error: "Nie udało się zapisać." };

  refresh();
  return { message: "Zapisano." };
}

// ---------------------------------------------------------------------------
// Krok 3: o mnie
// ---------------------------------------------------------------------------

export async function saveAbout(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = aboutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("tutors")
    .update({
      bio: parsed.data.bio,
      education: parsed.data.education || null,
      experience: parsed.data.experience || null,
      video_url: parsed.data.videoUrl || null,
    })
    .eq("id", user.id);
  // constraint w bazie łapie to, co ewentualnie przepuściłaby walidacja w aplikacji
  if (error?.code === "23514") return { error: "Usuń dane kontaktowe (telefon, e-mail, linki, komunikatory)." };
  if (error) return { error: "Nie udało się zapisać." };

  refresh();
  redirect("/onboarding/tutor/4");
}

// ---------------------------------------------------------------------------
// Krok 4: dostępność
// ---------------------------------------------------------------------------

export async function addRule(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = ruleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);

  const supabase = await createClient();
  const { data: rules } = await supabase
    .from("availability_rules")
    .select("weekday, start_time, end_time")
    .eq("tutor_id", user.id);
  if (overlapsExisting(rules ?? [], parsed.data)) {
    return { error: "Ten przedział nachodzi na inny w tym samym dniu." };
  }

  const { error } = await supabase.from("availability_rules").insert({
    tutor_id: user.id,
    weekday: parsed.data.weekday,
    start_time: parsed.data.start,
    end_time: parsed.data.end,
  });
  if (error) return { error: "Nie udało się dodać przedziału." };

  refresh();
  return { message: "Dodano." };
}

/** Zmiana dnia i godzin istniejącego przedziału (bez nachodzenia na inne w tym dniu). */
export async function updateRule(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Nie znaleziono przedziału." };
  const parsed = ruleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);

  const supabase = await createClient();
  const { data: rules } = await supabase.from("availability_rules").select("id, weekday, start_time, end_time").eq("tutor_id", user.id);
  if (overlapsExisting((rules ?? []).filter((r) => r.id !== id.data), parsed.data)) {
    return { error: "Ten przedział nachodzi na inny w tym samym dniu." };
  }
  const { error } = await supabase
    .from("availability_rules")
    .update({ weekday: parsed.data.weekday, start_time: parsed.data.start, end_time: parsed.data.end })
    .eq("id", id.data)
    .eq("tutor_id", user.id);
  if (error) return { error: "Nie udało się zapisać zmian." };

  refresh();
  return { message: "Zapisano." };
}

export async function deleteRule(formData: FormData) {
  const user = await requireRole(["tutor"]);
  const supabase = await createClient();
  await supabase
    .from("availability_rules")
    .delete()
    .eq("id", z.uuid().parse(formData.get("id")))
    .eq("tutor_id", user.id);
  refresh();
}

export async function saveCalendarSettings(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = calendarSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Nieprawidłowe ustawienia." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("tutors")
    .update({
      buffer_min: parsed.data.bufferMin,
      min_notice_h: parsed.data.minNoticeH,
      slot_step_min: parsed.data.slotStepMin,
    })
    .eq("id", user.id);
  if (error) return { error: "Nie udało się zapisać." };

  refresh();
  return { message: "Zapisano ustawienia." };
}

// ---------------------------------------------------------------------------
// Krok 5: zasady i publikacja
// ---------------------------------------------------------------------------

export async function publishProfile(_prev: StepState, formData: FormData): Promise<StepState> {
  const user = await requireRole(["tutor"]);
  const parsed = publishSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("tutors")
    .update({
      cancellation_window_h: parsed.data.cancellationWindowH,
      trial_price_pct: parsed.data.trial === "none" ? null : Number(parsed.data.trial),
    })
    .eq("id", user.id);
  if (error) return { error: "Nie udało się zapisać ustawień." };

  // Kompletność sprawdza serwer na świeżych danych; status i akceptację regulaminu
  // może ustawić tylko serwer (brak grantu kolumnowego dla użytkownika).
  const own = await getOwnTutor(user.id);
  if (!own.progress.canPublish) return { error: own.progress.missing.join(" ") };

  const admin = createAdminClient();
  const { error: publishError } = await admin
    .from("tutors")
    .update({ status: "active", terms_accepted_at: new Date().toISOString() })
    .eq("id", user.id)
    .in("status", ["draft", "pending", "active"]);
  if (publishError) return { error: "Nie udało się opublikować profilu." };

  refresh();
  revalidatePath(`/korepetytor/${own.tutor.slug}`);
  redirect("/tutor?opublikowano=1");
}

// ---------------------------------------------------------------------------
// Tryb wakacyjny (ukrycie w wyszukiwarce)
// ---------------------------------------------------------------------------

export async function setVacationMode(formData: FormData) {
  const user = await requireRole(["tutor"]);
  const supabase = await createClient();
  await supabase
    .from("tutors")
    .update({ vacation_mode: formData.get("vacation") === "on" })
    .eq("id", user.id);
  refresh();
}
