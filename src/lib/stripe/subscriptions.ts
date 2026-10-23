import "server-only";
import type Stripe from "stripe";
import { BRAND_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Abonament Pro korepetytora (SPEC.md "Abonament Pro"): Stripe Billing, karta,
 * odnowienie co miesiąc, anulowanie na koniec okresu przez Customer Portal.
 * Plan w bazie (tutors.plan) wynika z subskrypcji — nigdy nie ustawia go klient.
 */

/** Status Stripe, przy którym korepetytor ma Pro. past_due = trwają ponowienia płatności (okres łaski). */
const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

export async function ensureCustomer(profileId: string, email: string | null): Promise<string> {
  const db = createAdminClient();
  const { data: profile } = await db.from("profiles").select("stripe_customer_id, full_name").eq("id", profileId).single();
  if (profile?.stripe_customer_id) return profile.stripe_customer_id;
  const customer = await getStripe().customers.create(
    { email: email ?? undefined, name: profile?.full_name || undefined, metadata: { profile_id: profileId } },
    { idempotencyKey: `customer_${profileId}` },
  );
  await db.from("profiles").update({ stripe_customer_id: customer.id }).eq("id", profileId);
  return customer.id;
}

export async function createProCheckout(tutorId: string, email: string | null): Promise<string> {
  const db = createAdminClient();
  const customer = await ensureCustomer(tutorId, email);
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const priceId = process.env.STRIPE_PRO_PRICE_ID;
  const { data: setting } = await db.from("settings").select("value").eq("key", "pro_monthly_price_grosze").single();

  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    locale: "pl",
    client_reference_id: tutorId,
    metadata: { kind: "pro_subscription", tutor_id: tutorId },
    subscription_data: { metadata: { tutor_id: tutorId } },
    // Cena z panelu Stripe (STRIPE_PRO_PRICE_ID) albo z settings, gdy produkt nie jest jeszcze utworzony
    line_items: [
      priceId
        ? { price: priceId, quantity: 1 }
        : {
            quantity: 1,
            price_data: {
              currency: "pln",
              unit_amount: Number(setting?.value ?? 9900),
              recurring: { interval: "month" },
              product_data: { name: `${BRAND_NAME} Pro` },
            },
          },
    ],
    success_url: `${appUrl}/tutor/plan?sukces=1`,
    cancel_url: `${appUrl}/tutor/plan`,
  });
  if (!session.url) throw new Error("Checkout Pro bez URL");
  return session.url;
}

/** Zapisuje stan subskrypcji i przelicza plan korepetytora ze wszystkich jego subskrypcji. */
export async function syncSubscription(sub: Stripe.Subscription): Promise<void> {
  const tutorId = sub.metadata?.tutor_id;
  if (!tutorId) return;
  const db = createAdminClient();
  const periodEnd = sub.items.data[0]?.current_period_end;

  await db.from("subscriptions").upsert(
    {
      tutor_id: tutorId,
      stripe_subscription_id: sub.id,
      status: sub.status,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    },
    { onConflict: "stripe_subscription_id" },
  );

  const { data: all } = await db.from("subscriptions").select("status, current_period_end").eq("tutor_id", tutorId);
  const active = (all ?? []).filter((s) => ACTIVE_STATUSES.has(s.status));
  await db
    .from("tutors")
    .update({
      plan: active.length ? "pro" : "free",
      plan_renews_at: active.map((s) => s.current_period_end).sort().at(-1) ?? null,
    })
    .eq("id", tutorId);
}

export async function refreshSubscription(subscriptionId: string): Promise<void> {
  await syncSubscription(await getStripe().subscriptions.retrieve(subscriptionId));
}

/** Uzgodnienie przy wejściu na /tutor/plan (lokalnie webhook może nie dotrzeć). */
export async function refreshTutorSubscriptions(tutorId: string): Promise<void> {
  const { data: profile } = await createAdminClient().from("profiles").select("stripe_customer_id").eq("id", tutorId).single();
  if (!profile?.stripe_customer_id) return;
  const subs = await getStripe().subscriptions.list({ customer: profile.stripe_customer_id, status: "all", limit: 10 });
  for (const sub of subs.data) await syncSubscription(sub);
}

/** Customer Portal: zmiana karty, faktury, anulowanie na koniec okresu. */
export async function billingPortalUrl(tutorId: string, email: string | null): Promise<string> {
  const stripe = getStripe();
  const customer = await ensureCustomer(tutorId, email);
  // w trybie testowym domyślna konfiguracja portalu może nie istnieć — tworzymy ją raz
  const configs = await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 });
  const configuration = configs.data[0]?.id
    ?? (
      await stripe.billingPortal.configurations.create({
        business_profile: { headline: `Abonament ${BRAND_NAME} Pro` },
        features: {
          invoice_history: { enabled: true },
          payment_method_update: { enabled: true },
          subscription_cancel: { enabled: true, mode: "at_period_end" },
        },
      })
    ).id;
  const session = await stripe.billingPortal.sessions.create({
    customer,
    configuration,
    locale: "pl",
    return_url: `${publicEnv().NEXT_PUBLIC_APP_URL}/tutor/plan`,
  });
  return session.url;
}
