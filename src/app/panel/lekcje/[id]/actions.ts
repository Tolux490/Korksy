"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { redirect } from "next/navigation";
import { cancelLesson, openDispute, requestReschedule } from "@/lib/booking/lesson-actions";
import { payLessonNow, payLessonWithWallet } from "@/lib/booking/start";
import { createAdminClient } from "@/lib/supabase/admin";
import { PAYER_ROLES } from "@/lib/roles";

const lessonId = z.uuid();

function done(id: string, result: { ok: true; message: string } | { ok: false; error: string }): FormState {
  revalidatePath(`/panel/lekcje/${id}`);
  revalidatePath("/panel");
  return result.ok ? { message: result.message } : { error: result.error };
}

/** "Opłać" lekcję serii (brak zapisanej karty albo nieudane obciążenie). */
export async function payScheduledLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const id = lessonId.parse(formData.get("lessonId"));
  const result = await payLessonNow(user, id);
  if (!result.ok) return { error: result.error };
  redirect(result.redirectTo);
}

export async function cancelAsPayer(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const id = lessonId.parse(formData.get("lessonId"));
  const refundTo = formData.get("refundTo") === "card" ? "card" : "wallet";
  const result = await cancelLesson(user, id, "student", refundTo);
  revalidatePath("/panel/platnosci");
  return done(id, result);
}

export async function payScheduledLessonWithWallet(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const id = lessonId.parse(formData.get("lessonId"));
  const result = await payLessonWithWallet(user, id);
  if (!result.ok) return { error: result.error };
  revalidatePath(`/panel/lekcje/${id}`);
  revalidatePath("/panel", "layout");
  redirect(result.redirectTo);
}

const rescheduleSchema = z.object({
  lessonId,
  newStart: z.iso.datetime({ error: "Wybierz nowy termin." }),
  message: z.string().trim().max(500).optional(),
});

export async function proposeNewTime(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const parsed = rescheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return done(parsed.data.lessonId, await requestReschedule(user, parsed.data.lessonId, parsed.data.newStart, parsed.data.message ?? ""));
}

const disputeSchema = z.object({
  lessonId,
  reason: z.enum(["tutor_no_show", "lesson_quality", "technical", "other"], { error: "Wybierz powód." }),
  description: z.string().trim().min(10, { error: "Opisz krótko, co się stało (min. 10 znaków)." }).max(2000),
});

export async function reportProblem(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const parsed = disputeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return done(parsed.data.lessonId, await openDispute(user, parsed.data.lessonId, parsed.data.reason, parsed.data.description));
}

const reviewSchema = z.object({
  lessonId,
  rating: z.coerce.number().int().min(1, { error: "Wybierz ocenę." }).max(5),
  text: z.string().trim().max(2000).optional(),
});

/** Opinia tylko po odbytej i opłaconej lekcji (SPEC.md "Profil korepetytora", pkt 4). */
export async function submitLessonReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(PAYER_ROLES);
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await createAdminClient().rpc("submit_review", {
    p_lesson_id: parsed.data.lessonId,
    p_author_id: user.id,
    p_rating: parsed.data.rating,
    p_text: parsed.data.text ?? "",
  });
  if (error) {
    if (error.message.includes("reviews_text_no_contact")) return { error: "Usuń z opinii dane kontaktowe i linki." };
    if (error.code === "23505") return { error: "Ta lekcja ma już Twoją opinię." };
    return { error: "Tej lekcji nie można ocenić." };
  }
  revalidatePath(`/panel/lekcje/${parsed.data.lessonId}`);
  return { message: "Dziękujemy za opinię!" };
}
