import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { LessonMode, TutorProfileData } from "@/lib/api-types";
import { LEVELS } from "@/lib/levels";
import { createAdminClient } from "@/lib/supabase/admin";
import { aboutSchema, calendarSettingsSchema, locationSchema } from "@/lib/tutor-forms";
import { getOwnTutor } from "@/lib/tutor-self";
import { getSubjects } from "@/lib/tutors";
import { meetingLinkSchema } from "@/lib/meeting-link";

/** GET /api/v1/tutor/profile — własny profil korepetytora do edycji (jak kreator na stronie) i postęp publikacji. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const [own, subjects] = await Promise.all([getOwnTutor(auth.user.id, auth.supabase), getSubjects()]);
  const t = own.tutor;
  return apiJson<TutorProfileData>({
    slug: t.slug,
    status: t.status,
    vacationMode: t.vacation_mode,
    photoUrl: t.photo_url,
    bio: t.bio ?? "",
    education: t.education ?? "",
    experience: t.experience ?? "",
    videoUrl: t.video_url ?? "",
    city: t.city,
    district: t.district,
    address: t.address ?? "",
    travelRadiusKm: t.travel_radius_km ?? 0,
    cancellationWindowH: t.cancellation_window_h,
    trialPricePct: t.trial_price_pct,
    bufferMin: t.buffer_min,
    minNoticeH: t.min_notice_h,
    slotStepMin: t.slot_step_min,
    meetingLink: t.meeting_link ?? "",
    offerings: own.offerings.map((o) => ({
      id: o.id,
      subject: o.subject?.name ?? "Przedmiot",
      levels: o.levels,
      modes: o.modes as LessonMode[],
      price45: o.price_45,
      price60: o.price_60,
      price90: o.price_90,
      package4: o.package4_discount_pct,
      package8: o.package8_discount_pct,
    })),
    subjects: subjects.map((s) => ({ id: s.id, name: s.name, slug: s.slug })),
    levels: LEVELS.map((l) => ({ value: l.value, label: l.label })),
    progress: { canPublish: own.progress.canPublish, missing: own.progress.missing },
  });
}

const rulesSchema = z.object({
  cancellationWindowH: z.number().refine((v) => [12, 24, 48].includes(v)),
  trial: z.enum(["none", "0", "50", "100"]),
  vacationMode: z.boolean(),
});

const sectionSchema = z.discriminatedUnion("section", [
  z.object({ section: z.literal("about"), bio: z.string(), education: z.string(), experience: z.string(), videoUrl: z.string() }),
  z.object({ section: z.literal("location"), address: z.string(), travelRadiusKm: z.number() }),
  z.object({ section: z.literal("calendar"), bufferMin: z.number(), minNoticeH: z.number(), slotStepMin: z.number() }),
  z.object({ section: z.literal("rules"), cancellationWindowH: z.number(), trial: z.string(), vacationMode: z.boolean() }),
  z.object({ section: z.literal("online"), meetingLink: z.string() }),
  z.object({ section: z.literal("publish"), terms: z.literal(true, { error: "Zaakceptuj regulamin, żeby opublikować profil." }) }),
]);

/**
 * PUT /api/v1/tutor/profile — zapis jednej sekcji profilu (te same zasady co kreator na stronie):
 * about (opis bez kontaktów), location, calendar (bufor, wyprzedzenie, krok), rules (odwołania, próbna, wakacje),
 * online (własny link do lekcji online), publish.
 */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, sectionSchema);
  if (isResponse(body)) return body;
  const tutors = auth.supabase.from("tutors");
  const fail = (message = "Nie udało się zapisać.") => apiError(422, "rejected", message);
  const issue = (e: z.ZodError) => apiError(400, "invalid_body", e.issues[0]?.message ?? "Sprawdź pola.");

  switch (body.section) {
    case "about": {
      const parsed = aboutSchema.safeParse(body);
      if (!parsed.success) return issue(parsed.error);
      const { error } = await tutors
        .update({
          bio: parsed.data.bio,
          education: parsed.data.education || null,
          experience: parsed.data.experience || null,
          video_url: parsed.data.videoUrl || null,
        })
        .eq("id", auth.user.id);
      if (error?.code === "23514") return fail("Usuń dane kontaktowe (telefon, e-mail, linki, komunikatory).");
      if (error) return fail();
      break;
    }
    case "location": {
      const parsed = locationSchema.safeParse(body);
      if (!parsed.success) return issue(parsed.error);
      const { error } = await tutors
        .update({ address: parsed.data.address || null, travel_radius_km: parsed.data.travelRadiusKm || null })
        .eq("id", auth.user.id);
      if (error) return fail();
      break;
    }
    case "calendar": {
      const parsed = calendarSettingsSchema.safeParse(body);
      if (!parsed.success) return issue(parsed.error);
      const { error } = await tutors
        .update({ buffer_min: parsed.data.bufferMin, min_notice_h: parsed.data.minNoticeH, slot_step_min: parsed.data.slotStepMin })
        .eq("id", auth.user.id);
      if (error) return fail();
      break;
    }
    case "rules": {
      const parsed = rulesSchema.safeParse(body);
      if (!parsed.success) return issue(parsed.error);
      const { error } = await tutors
        .update({
          cancellation_window_h: parsed.data.cancellationWindowH,
          trial_price_pct: parsed.data.trial === "none" ? null : Number(parsed.data.trial),
          vacation_mode: parsed.data.vacationMode,
        })
        .eq("id", auth.user.id);
      if (error) return fail();
      break;
    }
    case "online": {
      const parsed = meetingLinkSchema.safeParse(body.meetingLink);
      if (!parsed.success) return issue(parsed.error);
      const { error } = await tutors.update({ meeting_link: parsed.data }).eq("id", auth.user.id);
      if (error) return fail("Ten link nie pasuje. Wklej link https do Zooma, Google Meet, Teams, Whereby albo Jitsi.");
      return apiJson({ message: parsed.data ? "Zapisano. Lekcje online, także już opłacone, prowadzą teraz pod ten link." : "Zapisano. Każda lekcja online dostanie własny pokój Jitsi." });
    }
    case "publish": {
      // kompletność sprawdza serwer na świeżych danych; status i akceptację regulaminu ustawia tylko serwer
      const own = await getOwnTutor(auth.user.id, auth.supabase);
      if (!own.progress.canPublish) return fail(own.progress.missing.join(" "));
      const { error } = await createAdminClient()
        .from("tutors")
        .update({ status: "active", terms_accepted_at: new Date().toISOString() })
        .eq("id", auth.user.id)
        .in("status", ["draft", "pending", "active"]);
      if (error) return fail("Nie udało się opublikować profilu.");
      return apiJson({ message: "Profil opublikowany. Rodzice już go widzą w wyszukiwarce." });
    }
  }
  return apiJson({ message: "Zapisano." });
}
