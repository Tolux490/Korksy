"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { cancelLesson, decideReschedule, markLessonOutcome } from "@/lib/booking/lesson-actions";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true; message: string } | { ok: false; error: string };

function done(lessonId: string, result: Result): FormState {
  revalidatePath(`/tutor/lekcje/${lessonId}`);
  revalidatePath("/tutor", "layout");
  return result.ok ? { message: result.message } : { error: result.error };
}

const outcomeSchema = z.object({ lessonId: z.uuid(), outcome: z.enum(["attended", "student_no_show"]) });

export async function markOutcome(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const { lessonId, outcome } = outcomeSchema.parse(Object.fromEntries(formData));
  return done(lessonId, await markLessonOutcome(user, lessonId, outcome));
}

export async function cancelAsTutor(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const lessonId = z.uuid().parse(formData.get("lessonId"));
  return done(lessonId, await cancelLesson(user, lessonId, "tutor"));
}

const decisionSchema = z.object({ lessonId: z.uuid(), requestId: z.uuid(), accept: z.enum(["1", "0"]) });

export async function answerReschedule(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const { lessonId, requestId, accept } = decisionSchema.parse(Object.fromEntries(formData));
  return done(lessonId, await decideReschedule(user, requestId, accept === "1"));
}

const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const noteSchema = z.object({
  lessonId: z.uuid(),
  topic: optionalText(200),
  wentWell: optionalText(2000),
  toImprove: optionalText(2000),
  homework: optionalText(2000),
  progress: z.coerce.number().int().min(1).max(5).optional().catch(undefined),
  privateNote: optionalText(4000),
});

/** Notatka z lekcji (SPEC.md "Lekcje", pkt 3). RLS: tylko korepetytor tej lekcji; prywatna część w osobnej tabeli. */
export async function saveLessonNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["tutor"]);
  const parsed = noteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Sprawdź pola notatki." };
  const n = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.from("lesson_notes").upsert(
    {
      lesson_id: n.lessonId,
      topic: n.topic,
      went_well: n.wentWell,
      to_improve: n.toImprove,
      homework: n.homework,
      progress: n.progress ?? null,
    },
    { onConflict: "lesson_id" },
  );
  if (error) return { error: "Nie udało się zapisać notatki." };

  if (n.privateNote) {
    await supabase
      .from("lesson_private_notes")
      .upsert({ lesson_id: n.lessonId, tutor_id: user.id, body: n.privateNote }, { onConflict: "lesson_id" });
  } else {
    await supabase.from("lesson_private_notes").delete().eq("lesson_id", n.lessonId);
  }
  revalidatePath(`/tutor/lekcje/${n.lessonId}`);
  return { message: "Notatka zapisana. Rodzic dostanie powiadomienie." };
}
