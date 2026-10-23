import { type NextRequest, NextResponse } from "next/server";
import { paymentDeps } from "@/lib/booking/adapters";
import { handleStripeEvent } from "@/lib/booking/payment-events";
import { getStripe } from "@/lib/stripe/server";

/**
 * POST /api/stripe/webhook — zdarzenia Stripe (SPEC.md "Webhooki").
 * Surowe body + weryfikacja podpisu; idempotencja przez tabelę stripe_events.
 * Lokalnie: stripe listen --forward-to localhost:3000/api/stripe/webhook
 *           (+ --forward-connect-to dla zdarzeń kont korepetytorów).
 */
export async function POST(request: NextRequest) {
  // dwa endpointy w Stripe = dwa sekrety: płatności platformy i zdarzenia kont korepetytorów (Connect)
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET].filter((s): s is string => !!s);
  const signature = request.headers.get("stripe-signature");
  if (!secrets.length || !signature) return NextResponse.json({ error: "not_configured" }, { status: 400 });

  const body = await request.text();
  let event;
  for (const secret of secrets) {
    try {
      event = getStripe().webhooks.constructEvent(body, signature, secret);
      break;
    } catch {
      // następny sekret
    }
  }
  if (!event) return NextResponse.json({ error: "invalid_signature" }, { status: 400 });

  try {
    const result = await handleStripeEvent(event, await paymentDeps());
    return NextResponse.json({ received: true, result });
  } catch (error) {
    // 500 = Stripe ponowi zdarzenie (z backoffem do 3 dni)
    console.error(`Stripe webhook ${event.type} ${event.id}:`, error);
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
