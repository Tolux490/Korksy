"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { CONTACT_KIND_MESSAGE, findContactInfo } from "@/lib/contact-info";
import { publicEnv } from "@/lib/env";
import { findCity, findDistrict } from "@/lib/geo";
import { LEVEL_VALUES } from "@/lib/levels";
import { BIO_MIN_LENGTH, overlapsExisting } from "@/lib/onboarding";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getOwnTutor } from "@/lib/tutor-self";

export interface StepState extends FormState {
  fieldErrors?: Record<string, string>;
}

function refresh() {
  revalidatePath("/onboarding/tutor", "layout");
  revalidatePath("/tutor", "layout");
}

const zlotyToGrosze = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v.replace(",", ".")))
  .pipe(
    z
      .string()
      .regex(/^\d{1,4}(\.\d{1,2})?$/, { error: "Podaj cenę w złotych, np. 80 albo 79,50." })
      .transform((v) => Math.round(Number(v) * 100))
      .refine((g) => g >= 1000 && g <= 100_000, { error: "Cena musi być między 10 a 1000 zł." })
      .nullable(),
  );

/** Najdłuższy dopuszczalny ciąg bez spacji — dłuższy to zwykle przypadkowe znaki albo zaszyfrowany kontakt. */
const MAX_WORD_LENGTH = 50;

const noContact = (label: string) =>
  z
    .string()
    .trim()
    .max(4000)
    .superRefine((text, ctx) => {
      const kind = findContactInfo(text);
      if (kind) ctx.addIssue({ code: "custom", message: `${label}: ${CONTACT_KIND_MESSAGE[kind]}` });
      if (text.split(/s+/).some((word) => word.length > MAX_WORD_LENGTH)) {
        ctx.addIssue({ code: "custom", message: `${label}: tekst zawiera bardzo długi ciąg znaków bez spacji.` });
      }
    });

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

const offeringSchema = z
  .object({
    subjectId: z.coerce.number().int().positive({ error: "Wybierz przedmiot." }),
    levels: z.array(z.enum(LEVEL_VALUES)).min(1, { error: "Zaznacz co najmniej jeden poziom." }),
    modes: z
      .array(z.enum(["online", "at_tutor", "at_student"]))
      .min(1, { error: "Zaznacz co najmniej jedną formę zajęć." }),
    price45: zlotyToGrosze,
    price60: zlotyToGrosze,
    price90: zlotyToGrosze,
    package4: z.coerce.number().int().min(0).max(50),
    package8: z.coerce.number().int().min(0).max(50),
  })
  .refine((o) => o.price45 ?? o.price60 ?? o.price90, {
    error: "Podaj cenę dla co najmniej jednej długości lekcji.",
    path: ["price60"],
  });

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
  if (error?.code === "23505") return { error: "Ten przedmiot jest już na liście. Usuń go, żeby zmienić ceny." };
  if (error) return { error: "Nie udało się dodać przedmiotu." };

  refresh();
  return { message: "Dodano przedmiot." };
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

const locationSchema = z.object({
  address: z.string().trim().max(200),
  travelRadiusKm: z.coerce.number().int().min(0).max(100),
});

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

const aboutSchema = z.object({
  bio: noContact("Bio").pipe(
    z.string().min(BIO_MIN_LENGTH, { error: `Bio musi mieć co najmniej ${BIO_MIN_LENGTH} znaków.` }),
  ),
  education: noContact("Wykształcenie").pipe(z.string().max(1000)),
  experience: noContact("Doświadczenie").pipe(z.string().max(2000)),
  videoUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}/.test(v),
      { error: "Wklej link do filmu na YouTube (youtube.com/watch?v=… albo youtu.be/…)." },
    ),
});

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

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Podaj godzinę." });
const ruleSchema = z
  .object({ weekday: z.coerce.number().int().min(1).max(7), start: time, end: time })
  .refine((r) => r.end > r.start, { error: "Koniec musi być po początku.", path: ["end"] });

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

const calendarSettingsSchema = z.object({
  bufferMin: z.coerce.number().refine((v) => [0, 10, 15, 30].includes(v)),
  minNoticeH: z.coerce.number().int().min(0).max(168),
  slotStepMin: z.coerce.number().refine((v) => [15, 30].includes(v)),
});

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

const publishSchema = z.object({
  cancellationWindowH: z.coerce.number().refine((v) => [12, 24, 48].includes(v)),
  trial: z.enum(["none", "0", "50", "100"]),
  terms: z.literal("on", { error: "Zaakceptuj regulamin, żeby opublikować profil." }),
});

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
