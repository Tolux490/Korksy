/**
 * Test dymny cennika i salda na prawdziwym Supabase + Stripe (tryb testowy):
 *  - nowy cennik: Pro 8% / 1 zł, Free własny uczeń 5% + 1 zł, abonament 129 zł,
 *  - lekcja kartą → odwołanie na saldo (bez zwrotu w Stripe) → lekcja opłacona saldem,
 *  - wypłata salda na kartę: prawdziwy zwrot w Stripe z płatności za odwołaną lekcję.
 *
 *   npx tsx scripts/smoke-wallet.mts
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

const tutorId = await user("Smoke Saldo", "tutor");
const parentId = await user("Smoke Rodzic", "parent");
let n = 0;

try {
  // --- cennik ------------------------------------------------------------------------------
  const fee = async (plan: "free" | "pro", source: "marketplace" | "own") =>
    (await admin.rpc("compute_platform_fee", { p_price: 8000, p_plan: plan, p_source: source })).data;
  check("Free, uczeń z wyszukiwarki: 12,00 zł", (await fee("free", "marketplace")) === 1200);
  check("Free, własny uczeń: 5,00 zł", (await fee("free", "own")) === 500);
  check("Pro, uczeń z wyszukiwarki: 6,40 zł", (await fee("pro", "marketplace")) === 640);
  check("Pro, własny uczeń: 1,00 zł", (await fee("pro", "own")) === 100);
  const { data: pro } = await admin.from("settings").select("value").eq("key", "pro_monthly_price_grosze").single();
  check("abonament Pro 129 zł", Number(pro?.value) === 12900);

  // --- saldo -------------------------------------------------------------------------------
  await admin.from("tutors").update({ status: "active", payouts_enabled: true, min_notice_h: 0 }).eq("id", tutorId);
  const { data: offering } = await admin
    .from("tutor_offerings")
    .insert({ tutor_id: tutorId, subject_id: 1, levels: ["liceum"], modes: ["online"], price_60: 8000 })
    .select("id")
    .single();
  const { data: child } = await admin.from("students").insert({ parent_id: parentId, first_name: "Ala", level: "liceum" }).select("id").single();
  const hold = async () => {
    n += 1;
    const start = new Date(Date.now() + (100 + n * 3) * 3_600_000);
    start.setUTCSeconds(0, 0);
    const { data, error } = await admin.rpc("create_booking_hold", {
      p_payer_id: parentId, p_student_id: child!.id, p_offering_id: offering!.id, p_type: "single", p_starts_at: start.toISOString(),
      p_duration_min: 60, p_mode: "online", p_notes: "", p_address: "", p_price: 8000, p_platform_fee: 1200, p_tutor_net: 6800, p_hold_minutes: 35,
    });
    if (error) throw error;
    return data![0];
  };
  const balance = async () => (await admin.rpc("wallet_balance", { p_payer_id: parentId })).data;

  const first = await hold();
  const pi = await stripe.paymentIntents.create({ amount: 8000, currency: "pln", payment_method: "pm_card_visa", payment_method_types: ["card"], confirm: true });
  await admin.rpc("confirm_booking_payment", {
    p_booking_id: first.booking_id, p_session_id: `cs_smoke_${first.booking_id}`, p_payment_intent_id: pi.id,
    p_charge_id: String(pi.latest_charge), p_method: "card", p_amount: 8000,
  });
  await admin.rpc("cancel_lesson", { p_lesson_id: first.lesson_id, p_actor_id: parentId, p_by: "student", p_outcome: "refund" });
  await admin.rpc("wallet_credit_lesson", { p_lesson_id: first.lesson_id, p_amount: 8000 });
  check("odwołanie ze zwrotem na saldo: saldo 80 zł", (await balance()) === 8000);
  const refundsBefore = await stripe.refunds.list({ payment_intent: pi.id });
  check("bez zwrotu w Stripe (brak opłaty za zwrot)", refundsBefore.data.length === 0);

  const second = await hold();
  const { data: paid, error: payError } = await admin.rpc("wallet_pay_booking", { p_booking_id: second.booking_id, p_payer_id: parentId });
  check("lekcja opłacona saldem: potwierdzona", !payError && paid?.[0]?.outcome === "confirmed", payError);
  check("saldo po płatności: 0 zł", (await balance()) === 0);

  await admin.rpc("cancel_lesson", { p_lesson_id: second.lesson_id, p_actor_id: parentId, p_by: "student", p_outcome: "refund" });
  await admin.rpc("wallet_credit_lesson", { p_lesson_id: second.lesson_id, p_amount: 8000 });
  check("odwołanie lekcji opłaconej saldem: pieniądze znów na saldzie", (await balance()) === 8000);

  // --- wypłata salda na kartę (jak cashOut w src/lib/wallet.ts) --------------------------------
  const { data: sources } = await admin.rpc("wallet_cashout_sources", { p_payer_id: parentId });
  check("źródło wypłaty: płatność kartą za odwołaną lekcję", sources?.[0]?.stripe_payment_intent_id === pi.id, sources);
  const refund = await stripe.refunds.create({ payment_intent: pi.id, amount: 8000 }, { idempotencyKey: `wallet_cashout_smoke_${pi.id}` });
  const { error: cashError } = await admin.rpc("wallet_record_cashout", {
    p_payer_id: parentId, p_payment_id: sources![0].payment_id, p_amount: 8000, p_stripe_refund_id: refund.id,
  });
  check(`wypłata salda: zwrot w Stripe ${refund.status}, saldo 0 zł`, !cashError && ["succeeded", "pending"].includes(refund.status ?? "") && (await balance()) === 0, cashError);
} finally {
  const { data: lessons } = await admin.from("lessons").select("id").eq("tutor_id", tutorId);
  const ids = (lessons ?? []).map((l) => l.id);
  await admin.from("wallet_entries").delete().eq("payer_id", parentId);
  const { data: pays } = await admin.from("payments").select("id").eq("payer_id", parentId);
  await admin.from("refunds").delete().in("payment_id", (pays ?? []).map((p) => p.id));
  await admin.from("payments").update({ lesson_id: null }).eq("payer_id", parentId);
  await admin.from("lessons").delete().in("id", ids);
  await admin.from("payments").delete().eq("payer_id", parentId);
  await admin.from("bookings").delete().eq("tutor_id", tutorId);
  for (const id of [tutorId, parentId]) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.log(`(sprzątanie: ${error.message})`);
  }
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
