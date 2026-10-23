import "server-only";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Saldo w aplikacji: zwrot za odwołaną lekcję trafia tu od razu (Stripe nie bierze opłaty za zwrot),
 * saldem płaci się za kolejne lekcje, a na życzenie saldo wraca na kartę (zwrot w Stripe).
 * Księga: tabela wallet_entries; zapis wyłącznie przez funkcje SQL (service role).
 */

export async function walletBalance(payerId: string): Promise<number> {
  const { data } = await createAdminClient().rpc("wallet_balance", { p_payer_id: payerId });
  return data ?? 0;
}

/** Uznanie salda za lekcję; idempotentne (drugi raz zwraca 0). */
export async function creditLessonToWallet(lessonId: string, amount: number, note?: string): Promise<number> {
  const { data, error } = await createAdminClient().rpc("wallet_credit_lesson", {
    p_lesson_id: lessonId,
    p_amount: amount,
    p_note: note,
  });
  if (error) throw new Error(`wallet_credit_lesson: ${error.message}`);
  return data ?? 0;
}

/** Ile salda da się teraz oddać na kartę (płatności, których lekcje nie są już aktywne). */
export async function cashoutAvailable(payerId: string): Promise<number> {
  const db = createAdminClient();
  const [balance, { data: sources }] = await Promise.all([walletBalance(payerId), db.rpc("wallet_cashout_sources", { p_payer_id: payerId })]);
  const refundable = (sources ?? []).reduce((sum, s) => sum + s.refundable, 0);
  return Math.max(0, Math.min(balance, refundable));
}

/**
 * Wypłata salda: zwroty w Stripe z kolejnych płatności-źródeł, każdy od razu zapisany.
 * Klucz idempotencji zależy od stanu płatności, więc ponowienie po błędzie nie zwraca dwa razy.
 */
export async function cashOut(payerId: string, amount: number): Promise<{ paid: number }> {
  const db = createAdminClient();
  const { data: sources, error } = await db.rpc("wallet_cashout_sources", { p_payer_id: payerId });
  if (error) throw new Error(`wallet_cashout_sources: ${error.message}`);

  let left = amount;
  for (const s of sources ?? []) {
    if (left <= 0) break;
    const part = Math.min(left, s.refundable);
    const refund = await getStripe().refunds.create(
      { payment_intent: s.stripe_payment_intent_id, amount: part, metadata: { reason: "wallet_cashout", payer_id: payerId } },
      { idempotencyKey: `wallet_cashout_${s.payment_id}_${s.refundable}_${part}` },
    );
    const { error: recordError } = await db.rpc("wallet_record_cashout", {
      p_payer_id: payerId,
      p_payment_id: s.payment_id,
      p_amount: part,
      p_stripe_refund_id: refund.id,
    });
    if (recordError) throw new Error(`wallet_record_cashout: ${recordError.message}`);
    left -= part;
  }
  return { paid: amount - left };
}
