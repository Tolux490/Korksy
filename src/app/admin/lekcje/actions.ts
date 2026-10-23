"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  lessonId: z.uuid(),
  status: z.enum(["confirmed", "cancelled", "completed", "disputed", "refunded", "paid_out"], { error: "Wybierz status." }),
  comment: z.string().trim().min(5, { error: "Komentarz jest obowiązkowy (min. 5 znaków)." }).max(1000),
});

/** Ręczna zmiana statusu z komentarzem (SPEC.md "panel admina" pkt 3); SQL zapisuje historię lekcji i log audytu. */
export async function setLessonStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { lessonId, status, comment } = parsed.data;

  const { error } = await createAdminClient().rpc("admin_set_lesson_status", {
    p_lesson_id: lessonId,
    p_to: status,
    p_admin_id: admin.id,
    p_comment: comment,
  });
  if (error) {
    if (error.message.includes("lessons_no_overlap")) return { error: "Ten termin koliduje z inną lekcją korepetytora." };
    return { error: `Nie udało się zmienić statusu (${error.message}).` };
  }
  revalidatePath(`/admin/lekcje/${lessonId}`);
  return { message: "Status zmieniony. Pamiętaj: pieniądze (zwrot, wypłata) ruszasz osobno, w Sporach albo Płatnościach." };
}
