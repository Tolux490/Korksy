"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { logAdminAction } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { resolveDispute } from "@/lib/booking/lesson-actions";

const schema = z.object({
  disputeId: z.uuid(),
  decision: z.enum(["refund", "tutor_no_show", "partial", "payout"], { error: "Wybierz decyzję." }),
  refundZl: z
    .string()
    .trim()
    .transform((v) => (v === "" ? 0 : Math.round(Number(v.replace(",", ".")) * 100)))
    .pipe(z.number().int().min(0)),
  note: z.string().trim().min(5, { error: "Uzasadnienie jest obowiązkowe (min. 5 znaków)." }).max(1000),
});

export async function decideDispute(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const result = await resolveDispute(admin, d.disputeId, d.decision, d.refundZl, d.note);
  if (result.ok) {
    await logAdminAction({ actorId: admin.id, action: "dispute_decided", targetType: "dispute", targetId: d.disputeId, comment: d.note, details: { decision: d.decision, refund: d.refundZl } });
  }
  revalidatePath("/admin/spory");
  return result.ok ? { message: result.message } : { error: result.error };
}
