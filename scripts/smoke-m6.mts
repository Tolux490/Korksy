/**
 * Test dymny M6 na prawdziwym Supabase + Stripe (tryb testowy):
 *  - pakiet 4 lekcji opłacony kartą testową → 3 lekcje z pakietu → wygaśnięcie → proporcjonalny zwrot w Stripe,
 *  - seria "co tydzień": 1. lekcja kartą z zapisem (setup_future_usage) → obciążenie off-session kolejnej lekcji,
 *  - sesja Checkout abonamentu Pro (PLN, co miesiąc).
 *
 *   npx tsx scripts/smoke-m6.mts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import Stripe from "stripe";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });
const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures += 1;
}
async function user(fullName: string, role: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email: `smoke-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@korkuj.test`,
    password: `Smoke-${crypto.randomUUID()}`,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });
  if (error || !data.user) throw error;
  return data.user.id;
}

const HOUR = 3_600_000;
const tutorId = await user("Smoke Pakiety", "tutor");
const parentId = await user("Smoke Rodzic", "parent");
const customer = await stripe.customers.create({ name: "Smoke Rodzic" });
await admin.from("profiles").update({ stripe_customer_id: customer.id }).eq("id", parentId);

try {
  await admin.from("tutors").update({ status: "active", payouts_enabled: true, min_notice_h: 0 }).eq("id", tutorId);
  const { data: offering } = await admin
    .from("tutor_offerings")
    .insert({ tutor_id: tutorId, subject_id: 1, levels: ["liceum"], modes: ["online"], price_60: 8000, package4_discount_pct: 5 })
    .select("id")
    .single();
  const { data: child } = await admin.from("students").insert({ parent_id: parentId, first_name: "Ala", level: "liceum" }).select("id").single();
  let slot = 0;
  const at = () => new Date(Date.now() + (200 + (slot += 3)) * HOUR).toISOString().replace(/:\d\d\.\d+Z$/, ":00.000Z");
  const charge = (amount: number, extra: Partial<Stripe.PaymentIntentCreateParams> = {}) =>
    stripe.paymentIntents.create({ amount, currency: "pln", customer: customer.id, payment_method: "pm_card_visa", payment_method_types: ["card"], confirm: true, ...extra });

  // --- pakiet 4 lekcji ------------------------------------------------------------
  const { data: pkgRows, error: pkgError } = await admin.rpc("create_package_hold", {
    p_payer_id: parentId, p_student_id: child!.id, p_offering_id: offering!.id, p_lessons_total: 4, p_starts_at: at(),
    p_duration_min: 60, p_mode: "online", p_address: "", p_notes: "", p_amount: 30400, p_hold_minutes: 35,
  });
  if (pkgError) throw pkgError;
  const pkg = pkgRows![0];
  const pi = await charge(30400);
  await admin.rpc("confirm_booking_payment", {
    p_booking_id: pkg.booking_id, p_session_id: `cs_smoke_${pkg.booking_id}`, p_payment_intent_id: pi.id,
    p_charge_id: String(pi.latest_charge), p_method: "card", p_amount: 30400,
  });
  for (let i = 0; i < 2; i += 1) {
    const { error } = await admin.rpc("book_from_package", { p_package_id: pkg.package_id, p_payer_id: parentId, p_starts_at: at(), p_mode: "online", p_address: "" });
    check(`lekcja ${i + 2} z pakietu zarezerwowana bez płatności`, !error, error);
  }
  const { data: p1 } = await admin.from("package_purchases").select("lessons_used").eq("id", pkg.package_id).single();
  check("pakiet: wykorzystane 3 z 4", p1?.lessons_used === 3);

  await admin.from("package_purchases").update({ valid_until: new Date(Date.now() - HOUR).toISOString() }).eq("id", pkg.package_id);
  const { data: expiring } = await admin.rpc("packages_to_expire");
  const row = expiring?.find((r) => r.package_id === pkg.package_id);
  check("wygasły pakiet: zwrot za 1 niewykorzystaną lekcję = 76 zł", row?.refund_amount === 7600, row);
  const refund = await stripe.refunds.create({ payment_intent: pi.id, amount: row!.refund_amount }, { idempotencyKey: `package_expiry_${pkg.package_id}` });
  await admin.rpc("record_package_expiry", { p_package_id: pkg.package_id, p_refund_amount: row!.refund_amount, p_stripe_refund_id: refund.id });
  const { data: p2 } = await admin.from("package_purchases").select("status, refunded_amount").eq("id", pkg.package_id).single();
  check(`zwrot w Stripe (${refund.status}) i pakiet wygaszony`, refund.amount === 7600 && p2?.status === "expired" && p2.refunded_amount === 7600, p2);

  // --- seria co tydzień -------------------------------------------------------------
  const first = Date.now() + 300 * HOUR;
  const starts = [0, 1, 2].map((w) => new Date(first + w * 7 * 24 * HOUR).toISOString());
  const { data: seriesRows, error: seriesError } = await admin.rpc("create_series_hold", {
    p_payer_id: parentId, p_student_id: child!.id, p_offering_id: offering!.id, p_starts: starts, p_duration_min: 60,
    p_mode: "online", p_address: "", p_notes: "", p_series_payment: "weekly", p_price: 8000, p_hold_minutes: 35,
  });
  if (seriesError) throw seriesError;
  const series = seriesRows![0];
  const firstPi = await charge(8000, { setup_future_usage: "off_session" });
  await admin.rpc("confirm_booking_payment", {
    p_booking_id: series.booking_id, p_session_id: `cs_smoke_${series.booking_id}`, p_payment_intent_id: firstPi.id,
    p_charge_id: String(firstPi.latest_charge), p_method: "card", p_amount: 8000, p_payment_method_id: String(firstPi.payment_method),
  });
  const { data: b } = await admin.from("bookings").select("stripe_payment_method_id").eq("id", series.booking_id).single();
  check("seria: 1. lekcja opłacona, karta zapisana do kolejnych", !!b?.stripe_payment_method_id);

  // druga lekcja wchodzi w okno 72 h
  await admin.from("lessons").update({ starts_at: new Date(Date.now() + 48 * HOUR).toISOString(), ends_at: new Date(Date.now() + 49 * HOUR).toISOString() }).eq("id", series.lesson_ids[1]);
  const { data: due } = await admin.rpc("scheduled_lessons_due", { p_within_hours: 72 });
  const dueRow = due?.find((d) => d.lesson_id === series.lesson_ids[1]);
  check("seria: 2. lekcja w kolejce do obciążenia 72 h przed", !!dueRow, due);
  await admin.rpc("create_lesson_payment", { p_lesson_id: series.lesson_ids[1] });
  const offSession = await stripe.paymentIntents.create(
    { amount: dueRow!.amount, currency: "pln", customer: dueRow!.customer_id, payment_method: dueRow!.payment_method_id, off_session: true, confirm: true },
    { idempotencyKey: `charge_${series.lesson_ids[1]}` },
  );
  const { data: outcome } = await admin.rpc("confirm_lesson_payment", {
    p_lesson_id: series.lesson_ids[1], p_payment_intent_id: offSession.id, p_charge_id: String(offSession.latest_charge), p_method: "card", p_amount: 8000,
  });
  const { data: l2 } = await admin.from("lessons").select("status").eq("id", series.lesson_ids[1]).single();
  check(`seria: obciążenie off-session zapisanej karty (${offSession.status}) → lekcja confirmed`, offSession.status === "succeeded" && outcome === "confirmed" && l2?.status === "confirmed", { outcome, l2 });

  // --- abonament Pro -----------------------------------------------------------------
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customer.id,
    line_items: [{ quantity: 1, price_data: { currency: "pln", unit_amount: 9900, recurring: { interval: "month" }, product_data: { name: "Korki Pro (smoke)" } } }],
    subscription_data: { metadata: { tutor_id: tutorId } },
    success_url: "http://localhost:3000/tutor/plan?sukces=1",
    cancel_url: "http://localhost:3000/tutor/plan",
  });
  check("Pro: sesja Checkout subskrypcji 99 zł/mies. (PLN)", session.mode === "subscription" && session.currency === "pln" && !!session.url);
  await stripe.checkout.sessions.expire(session.id);
} finally {
  const { data: lessons } = await admin.from("lessons").select("id").eq("tutor_id", tutorId);
  const ids = (lessons ?? []).map((l) => l.id);
  await admin.from("refunds").delete().in("payment_id", ((await admin.from("payments").select("id").eq("payer_id", parentId)).data ?? []).map((p) => p.id));
  await admin.from("payments").update({ lesson_id: null }).eq("payer_id", parentId);
  await admin.from("lessons").delete().in("id", ids);
  await admin.from("package_purchases").delete().eq("tutor_id", tutorId);
  await admin.from("payments").delete().eq("payer_id", parentId);
  await admin.from("bookings").delete().eq("tutor_id", tutorId);
  for (const id of [tutorId, parentId]) await admin.auth.admin.deleteUser(id);
  await stripe.customers.del(customer.id).catch(() => {});
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
