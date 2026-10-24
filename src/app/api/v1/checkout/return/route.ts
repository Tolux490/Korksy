import { type NextRequest, NextResponse } from "next/server";
import { paymentDeps } from "@/lib/booking/adapters";
import { appReturnTarget, isAppReturnUrl } from "@/lib/booking/app-return";
import { applyCheckoutSession } from "@/lib/booking/payment-events";
import { publicEnv } from "@/lib/env";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/v1/checkout/return?session_id=…&r=<adres aplikacji> — powrót ze Stripe Checkout otwartego w aplikacji.
 * Przeglądarka w aplikacji nie jest zalogowana na stronie, więc bez logowania: identyfikator sesji Stripe
 * jest nie do zgadnięcia, a potwierdzenie to ten sam idempotentny kod co webhook (zatwierdza tylko to, co Stripe
 * uznał za zapłacone). Na koniec przekierowanie do aplikacji z wynikiem; aplikacja zamyka okno płatności.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const back = params.get("r");
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const sessionId = params.get("session_id");

  if (!isAppReturnUrl(back)) {
    // stary link albo zły adres: zwykła strona (z logowaniem)
    return NextResponse.redirect(sessionId?.startsWith("cs_") ? `${appUrl}/rezerwacja/sukces?session_id=${sessionId}` : appUrl, 303);
  }
  if (params.get("cancelled") === "1" || !sessionId?.startsWith("cs_")) {
    return NextResponse.redirect(appReturnTarget(back, { status: "cancelled" }), 303);
  }

  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    const result = await applyCheckoutSession(session, await paymentDeps());
    const bookingId = session.metadata?.booking_id ?? session.client_reference_id ?? null;
    let lesson = result.state === "confirmed" ? (result.lessons[0]?.lessonId ?? null) : (session.metadata?.lesson_id ?? null);
    if (!lesson && bookingId) {
      const { data } = await createAdminClient().from("lessons").select("id").eq("booking_id", bookingId).order("starts_at").limit(1).maybeSingle();
      lesson = data?.id ?? null;
    }
    const status = result.state === "ignored" ? "pending" : result.state;
    return NextResponse.redirect(appReturnTarget(back, { status, lesson, booking: bookingId }), 303);
  } catch (e) {
    console.error("checkout return", e);
    return NextResponse.redirect(appReturnTarget(back, { status: "pending" }), 303);
  }
}
