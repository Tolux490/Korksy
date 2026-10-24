import "server-only";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Płacący wrócił z płatności bez płacenia: zwalniamy termin od razu (zamiast czekać na wygaśnięcie blokady)
 * i zamykamy sesję Stripe, żeby nie dało się już zapłacić. Gdy w międzyczasie zapłacono, nic nie ruszamy.
 * Strona (/rezerwacja/anulowano) i aplikacja (POST /api/v1/bookings/<id>/abandon) wołają ten sam kod.
 */
export async function abandonCheckout(bookingId: string, payerId: string): Promise<"paid" | "released" | "nothing" | "not_found"> {
  const db = createAdminClient();
  const { data: booking } = await db
    .from("bookings")
    .select("id, status, payments(stripe_checkout_session_id)")
    .eq("id", bookingId)
    .eq("payer_id", payerId)
    .maybeSingle();
  if (!booking) return "not_found";
  const sessionId = booking.payments[0]?.stripe_checkout_session_id;
  if (booking.status !== "pending" || !sessionId) return "nothing";

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  // zapłacone w innym oknie? wtedy to nie jest anulowanie
  if (session.payment_status === "paid" || session.status === "complete") return "paid";
  if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
  await db.rpc("fail_booking_payment", { p_booking_id: booking.id, p_reason: "checkout_cancelled" });
  return "released";
}
