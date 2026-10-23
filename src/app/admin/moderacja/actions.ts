"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { logAdminAction } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const note = (formData: FormData) => String(formData.get("comment") ?? "").trim().slice(0, 1000) || null;

function done(message: string): FormState {
  revalidatePath("/admin/moderacja");
  revalidatePath("/admin", "layout");
  return { message };
}

/** Zgłoszona wiadomość sprawdzona (dalsze kroki — np. zawieszenie — na karcie konta). */
export async function closeMessageReport(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const messageId = z.uuid().parse(formData.get("messageId"));
  await createAdminClient().from("messages").update({ moderated_at: new Date().toISOString() }).eq("id", messageId);
  await logAdminAction({ actorId: admin.id, action: "message_closed", targetType: "message", targetId: messageId, comment: note(formData) });
  return done("Zgłoszenie zamknięte.");
}

/** Wykryte próby podania kontaktu danego nadawcy — oznacz wszystkie jako przejrzane. */
export async function closeMaskedAttempts(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const senderId = z.uuid().parse(formData.get("senderId"));
  await createAdminClient()
    .from("messages")
    .update({ moderated_at: new Date().toISOString() })
    .eq("sender_id", senderId)
    .eq("is_masked", true)
    .is("moderated_at", null);
  await logAdminAction({ actorId: admin.id, action: "message_closed", targetType: "user", targetId: senderId, comment: note(formData) ?? "próby kontaktu przejrzane" });
  return done("Oznaczono jako przejrzane.");
}

const reviewSchema = z.object({ reviewId: z.uuid(), op: z.enum(["hide", "restore", "close"]) });

/** Opinia: ukryj (nie liczy się do średniej), przywróć albo zamknij zgłoszenie bez zmian. */
export async function moderateReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const { reviewId, op } = reviewSchema.parse(Object.fromEntries(formData));
  const comment = note(formData);
  if (op === "hide" && (!comment || comment.length < 5)) return { error: "Podaj powód ukrycia (min. 5 znaków)." };

  const now = new Date().toISOString();
  const update = op === "hide" ? { is_hidden: true, moderated_at: now } : op === "restore" ? { is_hidden: false, moderated_at: now } : { moderated_at: now };
  await createAdminClient().from("reviews").update(update).eq("id", reviewId);
  await logAdminAction({
    actorId: admin.id,
    action: op === "hide" ? "review_hidden" : op === "restore" ? "review_restored" : "review_closed",
    targetType: "review",
    targetId: reviewId,
    comment,
  });
  return done(op === "hide" ? "Opinia ukryta, średnia przeliczona." : op === "restore" ? "Opinia przywrócona." : "Zgłoszenie zamknięte.");
}
