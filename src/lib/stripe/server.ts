import "server-only";
import Stripe from "stripe";

let client: Stripe | null = null;

/** Czy klucze Stripe są skonfigurowane (bez nich rezerwacja płatna pokazuje komunikat, reszta działa). */
export function stripeConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

/** Klient Stripe — tworzony leniwie, żeby build nie wymagał klucza. Tylko tryb testowy w prototypie. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Brak STRIPE_SECRET_KEY w .env.local (klucz testowy sk_test_…).");
  if (!key.startsWith("sk_test_") && process.env.ALLOW_STRIPE_LIVE !== "1") {
    throw new Error("Prototyp działa tylko z testowym kluczem Stripe (sk_test_…).");
  }
  client ??= new Stripe(key, { appInfo: { name: "korki-prototyp" } });
  return client;
}
