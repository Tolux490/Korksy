"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  tutorId: z.uuid(),
  decision: z.enum(["approved", "needs_changes", "rejected"]),
  note: z.string().trim().max(1000),
});

/** Decyzja: akceptuj / poproś o poprawkę / odrzuć z powodem (funkcja SQL pisze log i powiadomienie). */
export async function decideVerification(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Wybierz decyzję." };
  const { tutorId, decision, note } = parsed.data;
  if (decision !== "approved" && note.length < 5) return { error: "Napisz korepetytorowi, co jest nie tak (min. 5 znaków)." };

  const { error } = await createAdminClient().rpc("decide_verification", {
    p_tutor_id: tutorId,
    p_admin_id: admin.id,
    p_decision: decision,
    p_note: note || undefined,
  });
  if (error) return { error: "Nie udało się zapisać decyzji." };
  revalidatePath("/admin/weryfikacja");
  return { message: decision === "approved" ? "Zaakceptowano. Znaczek jest już na profilu." : "Zapisano. Korepetytor dostanie e-mail." };
}
