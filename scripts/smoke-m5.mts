/**
 * Test dymny M5 na prawdziwym Supabase + Stripe (tryb testowy):
 *  - płatność testową kartą (pm_card_visa) → odwołanie ponad 24 h przed → zwrot w Stripe,
 *  - późne odwołanie → completed (late_cancel), bez zwrotu,
 *  - oznaczenie lekcji, spór w oknie 48 h, kolejka wypłat (payouts_due), zapis wypłaty,
 *  - funkcje M5 niedostępne dla zwykłego użytkownika.
 *
 *   npx tsx scripts/smoke-m5.mts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import Stripe from "stripe";
import type { Database } from "../src/lib/database.types";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures += 1;
}

const password = `Smoke-${crypto.randomUUID()}`;
async function user(fullName: string, role: string) {
  const email = `smoke-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@korkuj.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName, role } });
  if (error || !data.user) throw error;
  return { id: data.user.id, email };
}

const tutor = await user("Smoke Po Lekcji", "tutor");
const parent = await user("Smoke Rodzic", "parent");

try {
  await admin.from("tutors").update({ status: "active", payouts_enabled: true, min_notice_h: 0 }).eq("id", tutor.id);
  const { data: offering } = await admin
    .from("tutor_offerings")
    .insert({ tutor_id: tutor.id, subject_id: 1, levels: ["liceum"], modes: ["online"], price_60: 8000 })
    .select("id")
    .single();
  const { data: child } = await admin.from("students").insert({ parent_id: parent.id, first_name: "Ala", level: "liceum" }).select("id").single();

  /** Rezerwacja opłacona prawdziwą testową kartą Stripe. */
  async function paidLesson(hoursFromNow: number) {
    const start = new Date(Date.now() + hoursFromNow * 3_600_000);
    start.setUTCSeconds(0, 0);
    const { data, error } = await admin.rpc("create_booking_hold", {
      p_payer_id: parent.id,
      p_student_id: child!.id,
      p_offering_id: offering!.id,
      p_type: "single",
      p_starts_at: start.toISOString(),
      p_duration_min: 60,
      p_mode: "online",
      p_notes: "",
      p_address: "",
      p_price: 8000,
      p_platform_fee: 1200,
      p_tutor_net: 6800,
      p_hold_minutes: 35,
    });
    if (error) throw error;
    const hold = data![0];
    const pi = await stripe.paymentIntents.create({
      amount: 8000,
      currency: "pln",
      payment_method: "pm_card_visa",
      payment_method_types: ["card"],
      confirm: true,
      metadata: { booking_id: hold.booking_id },
    });
    await admin.rpc("confirm_booking_payment", {
      p_booking_id: hold.booking_id,
      p_session_id: `cs_smoke_${hold.booking_id}`,
      p_payment_intent_id: pi.id,
      p_charge_id: String(pi.latest_charge),
      p_method: "card",
      p_amount: 8000,
    });
    return { lessonId: hold.lesson_id, paymentId: hold.payment_id!, pi };
  }
  const lessonStatus = async (id: string) =>
    (await admin.from("lessons").select("status, completion_reason").eq("id", id).single()).data!;

  // 1. odwołanie ponad 24 h przed → cancelled + zwrot w Stripe
  const early = await paidLesson(72);
  check("płatność testową kartą: lekcja confirmed", (await lessonStatus(early.lessonId)).status === "confirmed");
  await admin.rpc("cancel_lesson", { p_lesson_id: early.lessonId, p_actor_id: parent.id, p_by: "student", p_outcome: "refund" });
  const refund = await stripe.refunds.create({ payment_intent: early.pi.id, amount: 8000 }, { idempotencyKey: `refund_${early.lessonId}_student_cancelled` });
  check("odwołanie > 24 h: cancelled", (await lessonStatus(early.lessonId)).status === "cancelled");
  check(`zwrot w Stripe: ${refund.status}, ${refund.amount / 100} zł`, ["succeeded", "pending"].includes(refund.status ?? "") && refund.amount === 8000);

  // 2. późne odwołanie → completed (late_cancel)
  const late = await paidLesson(3);
  await admin.rpc("cancel_lesson", { p_lesson_id: late.lessonId, p_actor_id: parent.id, p_by: "student", p_outcome: "late_cancel" });
  check("odwołanie < 24 h: completed (late_cancel), bez zwrotu", JSON.stringify(await lessonStatus(late.lessonId)) === JSON.stringify({ status: "completed", completion_reason: "late_cancel" }));

  // 3. lekcja w przeszłości → oznaczenie → spór
  const past = await paidLesson(0.05);
  await admin.from("lessons").update({ starts_at: new Date(Date.now() - 2 * 3_600_000).toISOString(), ends_at: new Date(Date.now() - 3_600_000).toISOString() }).eq("id", past.lessonId);
  const mark = await admin.rpc("mark_lesson_outcome", { p_lesson_id: past.lessonId, p_actor_id: tutor.id, p_outcome: "attended" });
  check("korepetytor oznacza: odbyła się", !mark.error && (await lessonStatus(past.lessonId)).status === "completed", mark.error);
  const dispute = await admin.rpc("open_dispute", { p_lesson_id: past.lessonId, p_actor_id: parent.id, p_reason: "lesson_quality", p_description: "test dymny" });
  check("rodzic zgłasza problem w oknie 48 h: disputed", !dispute.error && (await lessonStatus(past.lessonId)).status === "disputed", dispute.error);

  // 4. kolejka wypłat: late_cancel po oknie sporu
  await admin.from("lessons").update({ starts_at: new Date(Date.now() - 100 * 3_600_000).toISOString(), ends_at: new Date(Date.now() - 99 * 3_600_000).toISOString() }).eq("id", late.lessonId);
  const { data: due } = await admin.rpc("payouts_due", { p_limit: 500 });
  const row = due?.find((r) => r.lesson_id === late.lessonId);
  check("payouts_due: lekcja po oknie sporu w kolejce (korepetytor bez konta Stripe → czeka)", !!row && row.ready === false, row);
  check("payouts_due: lekcja ze sporem wstrzymana", !due?.some((r) => r.lesson_id === past.lessonId));
  await admin.rpc("record_payout", { p_lesson_id: late.lessonId, p_stripe_transfer_id: "tr_smoke", p_amount: 6800 });
  check("record_payout: completed → paid_out", (await lessonStatus(late.lessonId)).status === "paid_out");

  // 5. zwykły użytkownik nie wywoła funkcji M5
  const asParent = createClient<Database>(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  await asParent.auth.signInWithPassword({ email: parent.email, password });
  const cheat = await asParent.rpc("cancel_lesson", { p_lesson_id: past.lessonId, p_actor_id: parent.id, p_by: "student", p_outcome: "refund" });
  check("rodzic nie wywoła cancel_lesson bezpośrednio (permission denied)", cheat.error?.code === "42501", cheat.error);
} finally {
  const { data: lessons } = await admin.from("lessons").select("id").eq("tutor_id", tutor.id);
  const ids = (lessons ?? []).map((l) => l.id);
  await admin.from("disputes").delete().in("lesson_id", ids);
  await admin.from("transfers").delete().in("lesson_id", ids);
  await admin.from("refunds").delete().in("lesson_id", ids);
  await admin.from("lessons").delete().eq("tutor_id", tutor.id);
  await admin.from("payments").delete().eq("payer_id", parent.id);
  await admin.from("bookings").delete().eq("tutor_id", tutor.id);
  for (const u of [tutor, parent]) await admin.auth.admin.deleteUser(u.id);
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
