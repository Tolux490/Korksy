"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/(auth)/actions";
import { logAdminAction } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { paymentDeps } from "@/lib/booking/adapters";
import { handleStripeEvent } from "@/lib/booking/payment-events";
import { formatPLN } from "@/lib/money/split";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

const commentSchema = z.string().trim().min(5, { error: "Komentarz jest obowiązkowy (min. 5 znaków)." }).max(1000);

/** „Wymaga uwagi” → sprawdzone (np. zwrot zrobiony ręcznie w Dashboardzie Stripe). */
export async function resolvePayment(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const paymentId = z.uuid().parse(formData.get("paymentId"));
  const comment = commentSchema.safeParse(formData.get("comment"));
  if (!comment.success) return { error: comment.error.issues[0].message };
  await createAdminClient().from("payments").update({ needs_attention: false }).eq("id", paymentId);
  await logAdminAction({ actorId: admin.id, action: "payment_resolved", targetType: "payment", targetId: paymentId, comment: comment.data });
  revalidatePath("/admin/platnosci");
  return { message: "Oznaczono jako rozwiązane." };
}

/** Zwrot w Stripe: pozostała kwota albo podana (zł). Idempotentny względem stanu zwrotów tej płatności. */
export async function refundPayment(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const paymentId = z.uuid().parse(formData.get("paymentId"));
  const comment = commentSchema.safeParse(formData.get("comment"));
  if (!comment.success) return { error: comment.error.issues[0].message };
  const rawAmount = String(formData.get("amountZl") ?? "").trim();

  const db = createAdminClient();
  const [{ data: payment }, { data: refunds }] = await Promise.all([
    db.from("payments").select("id, amount, stripe_payment_intent_id, booking_id").eq("id", paymentId).single(),
    db.from("refunds").select("amount").eq("payment_id", paymentId),
  ]);
  if (!payment?.stripe_payment_intent_id) return { error: "Ta płatność nie ma płatności w Stripe." };
  const refundedSoFar = (refunds ?? []).reduce((s, r) => s + r.amount, 0);
  const remaining = payment.amount - refundedSoFar;
  const amount = rawAmount ? Math.round(Number(rawAmount.replace(",", ".")) * 100) : remaining;
  if (!Number.isInteger(amount) || amount <= 0) return { error: "Podaj poprawną kwotę." };
  if (amount > remaining) return { error: `Najwyżej ${formatPLN(remaining)} (reszta już zwrócona).` };

  let refundId: string;
  try {
    const refund = await getStripe().refunds.create(
      { payment_intent: payment.stripe_payment_intent_id, amount, metadata: { payment_id: paymentId, reason: "admin" } },
      { idempotencyKey: `admin_refund_${paymentId}_${refundedSoFar}_${amount}` },
    );
    refundId = refund.id;
  } catch (e) {
    return { error: `Stripe odmówił zwrotu: ${e instanceof Error ? e.message : "nieznany błąd"}` };
  }

  // lekcja, jeśli płatność dotyczy jednej (pakiety i serie z góry: bez przypisania)
  const { data: lessons } = await db.from("lessons").select("id").eq("payment_id", paymentId);
  await db
    .from("refunds")
    .upsert(
      {
        payment_id: paymentId,
        lesson_id: lessons?.length === 1 ? lessons[0].id : null,
        amount,
        stripe_refund_id: refundId,
        reason: "admin",
      },
      { onConflict: "stripe_refund_id", ignoreDuplicates: true },
    );
  await db
    .from("payments")
    .update({ status: refundedSoFar + amount >= payment.amount ? "refunded" : "partially_refunded", needs_attention: false })
    .eq("id", paymentId);
  await logAdminAction({
    actorId: admin.id,
    action: "payment_refunded",
    targetType: "payment",
    targetId: paymentId,
    comment: comment.data,
    details: { amount, stripe_refund_id: refundId },
  });
  revalidatePath("/admin/platnosci");
  return { message: `Zwrócono ${formatPLN(amount)}. Status lekcji zmień ręcznie, jeśli trzeba (Lekcje).` };
}

/** Zdarzenie Stripe, którego nie ma w stripe_events (webhook nie doszedł / błąd) → przetworzenie tym samym kodem. */
export async function replayStripeEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["admin"]);
  const eventId = z.string().regex(/^evt_[A-Za-z0-9]+$/).parse(formData.get("eventId"));
  try {
    const event = await getStripe().events.retrieve(eventId);
    const result = await handleStripeEvent(event, await paymentDeps());
    await logAdminAction({ actorId: admin.id, action: "webhook_replayed", targetType: "stripe_event", targetId: eventId, details: { type: event.type, result } });
    revalidatePath("/admin/platnosci");
    return { message: result === "duplicate" ? "Już było przetworzone." : "Przetworzono." };
  } catch (e) {
    return { error: `Nie udało się: ${e instanceof Error ? e.message : "nieznany błąd"}` };
  }
}
