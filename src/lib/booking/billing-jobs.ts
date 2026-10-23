import "server-only";
import { getSettings } from "@/lib/settings";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Seria "co tydzień": obciążenie zapisanej karty X h przed lekcją (SPEC.md "Lekcje cykliczne
 * z zapisanej karty"). Nieudane obciążenie (np. wymagane 3-D Secure) = rodzic płaci linkiem
 * "Opłać" w panelu; bez płatności 24 h przed termin wraca (expire_unpaid_scheduled w pg_cron).
 */
export async function chargeUpcomingSeries(): Promise<{ charged: number; failed: number }> {
  const db = createAdminClient();
  const settings = await getSettings();
  const { data: due, error } = await db.rpc("scheduled_lessons_due", { p_within_hours: settings.series_charge_before_h });
  if (error) throw new Error(`scheduled_lessons_due: ${error.message}`);

  let charged = 0;
  let failed = 0;
  for (const row of due ?? []) {
    const { error: paymentError } = await db.rpc("create_lesson_payment", { p_lesson_id: row.lesson_id });
    if (paymentError) {
      failed += 1;
      continue;
    }
    try {
      const pi = await getStripe().paymentIntents.create(
        {
          amount: row.amount,
          currency: "pln",
          customer: row.customer_id,
          payment_method: row.payment_method_id,
          off_session: true,
          confirm: true,
          transfer_group: `booking_${row.booking_id}`,
          metadata: { lesson_id: row.lesson_id, kind: "series_lesson" },
        },
        { idempotencyKey: `charge_${row.lesson_id}` },
      );
      if (pi.status !== "succeeded") throw new Error(`PaymentIntent ${pi.status}`);
      const { error: confirmError } = await db.rpc("confirm_lesson_payment", {
        p_lesson_id: row.lesson_id,
        p_payment_intent_id: pi.id,
        p_charge_id: typeof pi.latest_charge === "string" ? pi.latest_charge : (pi.latest_charge?.id ?? ""),
        p_method: "card",
        p_amount: row.amount,
      });
      if (confirmError) throw new Error(confirmError.message);
      charged += 1;
    } catch (e) {
      // karta odrzucona / wymaga potwierdzenia — rodzic zapłaci linkiem "Opłać"
      console.error(`Obciążenie lekcji serii ${row.lesson_id}:`, (e as Error).message);
      await db.rpc("fail_lesson_payment", { p_lesson_id: row.lesson_id });
      failed += 1;
    }
  }
  return { charged, failed };
}

/** Pakiety po terminie ważności: proporcjonalny zwrot za niewykorzystane lekcje (SPEC.md "Produkty płatnicze", pkt 3). */
export async function expirePackages(): Promise<{ expired: number; refunded: number }> {
  const db = createAdminClient();
  const { data: due, error } = await db.rpc("packages_to_expire");
  if (error) throw new Error(`packages_to_expire: ${error.message}`);

  let expired = 0;
  let refunded = 0;
  for (const row of due ?? []) {
    try {
      let refundId = "";
      if (row.refund_amount > 0 && row.payment_intent_id) {
        const refund = await getStripe().refunds.create(
          { payment_intent: row.payment_intent_id, amount: row.refund_amount, metadata: { package_id: row.package_id } },
          { idempotencyKey: `package_expiry_${row.package_id}` },
        );
        refundId = refund.id;
        refunded += row.refund_amount;
      }
      const { error: recordError } = await db.rpc("record_package_expiry", {
        p_package_id: row.package_id,
        p_refund_amount: row.refund_amount,
        p_stripe_refund_id: refundId || `none_${row.package_id}`,
      });
      if (recordError) throw new Error(recordError.message);
      expired += 1;
    } catch (e) {
      console.error(`Wygaszenie pakietu ${row.package_id}:`, (e as Error).message);
    }
  }
  return { expired, refunded };
}
