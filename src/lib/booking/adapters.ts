import "server-only";
import { refundLessonPayment } from "@/lib/booking/lesson-actions";
import type { LessonOutcome, PaymentDeps } from "@/lib/booking/payment-events";
import { getSettings } from "@/lib/settings";
import { fetchPayoutStatus, type PayoutStatus } from "@/lib/stripe/connect";
import { refreshSubscription } from "@/lib/stripe/subscriptions";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Produkcyjne zależności obsługi płatności: Supabase (service role) + Stripe. */
export async function paymentDeps(): Promise<PaymentDeps> {
  const db = createAdminClient();
  const stripe = getStripe();
  const settings = await getSettings();

  return {
    asyncHoldHours: settings.async_payment_hold_h,

    async isEventProcessed(eventId) {
      const { data } = await db.from("stripe_events").select("id").eq("id", eventId).maybeSingle();
      return !!data;
    },

    async markEventProcessed(eventId, type) {
      await db.from("stripe_events").upsert({ id: eventId, type }, { onConflict: "id", ignoreDuplicates: true });
    },

    async retrievePayment(paymentIntentId) {
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
      const charge = typeof pi.latest_charge === "object" ? pi.latest_charge : null;
      return {
        chargeId: charge?.id ?? (typeof pi.latest_charge === "string" ? pi.latest_charge : null),
        method: charge?.payment_method_details?.type ?? pi.payment_method_types[0] ?? null,
        // karta zapisana do obciążeń serii (setup_future_usage) — BLIK nie jest wielokrotnego użytku
        paymentMethodId: typeof pi.payment_method === "string" && charge?.payment_method_details?.type === "card" ? pi.payment_method : null,
      };
    },

    async confirmPayment(a) {
      const { data, error } = await db.rpc("confirm_booking_payment", {
        p_booking_id: a.bookingId,
        p_session_id: a.sessionId,
        p_payment_intent_id: a.paymentIntentId,
        p_charge_id: a.chargeId ?? "",
        p_method: a.method ?? "",
        p_amount: a.amount,
        p_payment_method_id: a.paymentMethodId ?? undefined,
      });
      if (error) throw new Error(`confirm_booking_payment: ${error.message}`);
      return (data ?? []).map((r) => ({ lessonId: r.lesson_id, outcome: r.outcome as LessonOutcome["outcome"] }));
    },

    async refundLesson({ lessonId, reason }) {
      const { data: lesson } = await db.from("lessons").select("price, payment_id, package_purchase_id").eq("id", lessonId).single();
      if (!lesson?.payment_id) throw new Error(`refundLesson: brak płatności dla lekcji ${lessonId}`);
      // lekcja z pakietu wróciła do puli w confirm_booking_payment — pieniędzy nie zwracamy
      if (lesson.package_purchase_id) return;
      await refundLessonPayment(lessonId, lesson.price, reason);
      await db.from("payments").update({ needs_attention: false }).eq("id", lesson.payment_id);
    },

    async confirmLessonPayment(a) {
      const { data, error } = await db.rpc("confirm_lesson_payment", {
        p_lesson_id: a.lessonId,
        p_payment_intent_id: a.paymentIntentId,
        p_charge_id: a.chargeId ?? "",
        p_method: a.method ?? "",
        p_amount: a.amount,
        p_session_id: a.sessionId ?? undefined,
      });
      if (error) throw new Error(`confirm_lesson_payment: ${error.message}`);
      return data as LessonOutcome["outcome"];
    },

    async failLessonPayment(lessonId) {
      await db.rpc("fail_lesson_payment", { p_lesson_id: lessonId });
    },

    refreshSubscription: (id) => refreshSubscription(id),

    async extendHold(bookingId, hours) {
      const { error } = await db.rpc("extend_booking_hold", { p_booking_id: bookingId, p_hours: hours });
      if (error) throw new Error(`extend_booking_hold: ${error.message}`);
    },

    async failPayment(bookingId, reason) {
      const { error } = await db.rpc("fail_booking_payment", { p_booking_id: bookingId, p_reason: reason });
      if (error) throw new Error(`fail_booking_payment: ${error.message}`);
    },

    refreshConnectedAccount: async (accountId) => syncPayoutStatus(await fetchPayoutStatus(accountId)),

    async flagChargeDispute(chargeId) {
      await db.from("payments").update({ needs_attention: true }).eq("stripe_charge_id", chargeId);
    },
  };
}

/** Status konta Connect → tutors (webhook account.updated albo wejście na /tutor/wyplaty). */
export async function syncPayoutStatus(status: PayoutStatus) {
  const { error } = await createAdminClient()
    .from("tutors")
    .update({
      payouts_enabled: status.payoutsEnabled,
      details_submitted: status.detailsSubmitted,
      stripe_requirements: status.currentlyDue,
    })
    .eq("stripe_account_id", status.accountId);
  if (error) throw new Error(`syncPayoutStatus: ${error.message}`);
}
