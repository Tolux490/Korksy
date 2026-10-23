/**
 * Test dymny M4 na prawdziwym Supabase (+ Stripe w trybie testowym, jeśli jest klucz):
 *  - rezerwacja: held → confirmed, idempotentne potwierdzenie, spóźniona płatność (wolny/zajęty termin),
 *  - zwykły użytkownik nie może potwierdzić płatności,
 *  - Stripe: sesja Checkout w PLN z metadanymi rezerwacji i kontem Connect Express (PL).
 *
 *   npx tsx scripts/smoke-m4.mts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import Stripe from "stripe";
import type { Database } from "../src/lib/database.types";
import { addDays, toWarsaw, warsawToUtc } from "../src/lib/warsaw-time";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const stripeKey = process.env.STRIPE_SECRET_KEY;

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures += 1;
}

const password = `Smoke-${crypto.randomUUID()}`;
async function user(fullName: string, role: string) {
  const email = `smoke-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@korkuj.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });
  if (error || !data.user) throw error;
  return { id: data.user.id, email };
}

const tutor = await user("Smoke Płatności", "tutor");
const parent = await user("Smoke Rodzic", "parent");
const other = await user("Smoke Inny", "parent");
let stripeAccountId: string | null = null;

try {
  await admin
    .from("tutors")
    .update({ status: "active", payouts_enabled: true, city: "Warszawa", address: "ul. Smoke 1", min_notice_h: 0 })
    .eq("id", tutor.id);
  const { data: offering } = await admin
    .from("tutor_offerings")
    .insert({ tutor_id: tutor.id, subject_id: 1, levels: ["liceum"], modes: ["online", "at_tutor"], price_60: 8000 })
    .select("id")
    .single();
  const kid = async (payer: string, name: string) =>
    (await admin.from("students").insert({ parent_id: payer, first_name: name, level: "liceum" }).select("id").single()).data!.id;
  const child = await kid(parent.id, "Ala");
  const otherChild = await kid(other.id, "Ola");

  let dayOffset = 2;
  const slot = () => {
    const date = addDays(toWarsaw(new Date()).date, dayOffset++);
    return warsawToUtc(date, 17 * 60)!.toISOString();
  };
  const hold = async (payer: string, student: string, start: string, mode: "online" | "at_tutor" = "online") => {
    const { data, error } = await admin.rpc("create_booking_hold", {
      p_payer_id: payer,
      p_student_id: student,
      p_offering_id: offering!.id,
      p_type: "single",
      p_starts_at: start,
      p_duration_min: 60,
      p_mode: mode,
      p_notes: "",
      p_address: "",
      p_price: 8000,
      p_platform_fee: 1200,
      p_tutor_net: 6800,
      p_hold_minutes: 35,
    });
    if (error) throw error;
    return data![0];
  };
  const confirm = async (bookingId: string) =>
    (
      await admin.rpc("confirm_booking_payment", {
        p_booking_id: bookingId,
        p_session_id: `cs_smoke_${bookingId}`,
        p_payment_intent_id: `pi_smoke_${bookingId}`,
        p_charge_id: `ch_smoke_${bookingId}`,
        p_method: "blik",
        p_amount: 8000,
      })
    ).data ?? [];
  const status = async (lessonId: string) =>
    (await admin.from("lessons").select("status, meeting_url, address").eq("id", lessonId).single()).data!;

  // 1. zwykła ścieżka
  const a = await hold(parent.id, child, slot(), "at_tutor");
  check("rezerwacja: lekcja held, adres ukryty przed płatnością", (await status(a.lesson_id)).status === "held" && !(await status(a.lesson_id)).address);
  const outcome = await confirm(a.booking_id);
  const after = await status(a.lesson_id);
  check("płatność: held → confirmed, adres korepetytora widoczny", outcome[0]?.outcome === "confirmed" && after.status === "confirmed" && after.address === "ul. Smoke 1", { outcome, after });
  check("drugie potwierdzenie (duplikat webhooka) = already", (await confirm(a.booking_id))[0]?.outcome === "already");

  // 2. zwykły użytkownik nie może „zapłacić” za siebie
  const asParent = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  await asParent.auth.signInWithPassword({ email: parent.email, password });
  const b = await hold(parent.id, child, slot());
  const cheat = await asParent.rpc("confirm_booking_payment", {
    p_booking_id: b.booking_id,
    p_session_id: "x",
    p_payment_intent_id: "x",
    p_charge_id: "x",
    p_method: "x",
    p_amount: 0,
  });
  check("rodzic nie potwierdzi płatności sam (permission denied)", cheat.error?.code === "42501", cheat.error);
  check("…a lekcja dalej czeka na płatność", (await status(b.lesson_id)).status === "held");

  // 3. spóźniona płatność
  const start = slot();
  const late = await hold(parent.id, child, start);
  await admin.rpc("fail_booking_payment", { p_booking_id: late.booking_id, p_reason: "checkout_expired" });
  const taken = await hold(other.id, otherChild, start);
  await confirm(taken.booking_id);
  const lateOutcome = await confirm(late.booking_id);
  const { data: latePayment } = await admin.from("payments").select("needs_attention").eq("booking_id", late.booking_id).single();
  check("spóźniona płatność za zajęty termin → conflict + flaga do zwrotu", lateOutcome[0]?.outcome === "conflict" && latePayment?.needs_attention === true, lateOutcome);

  // 4. Stripe (tryb testowy)
  if (!stripeKey?.startsWith("sk_test_")) {
    console.log("- Stripe: brak testowego klucza w .env.local, pomijam");
  } else {
    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      currency: "pln",
      client_reference_id: b.booking_id,
      line_items: [{ quantity: 1, price_data: { currency: "pln", unit_amount: 8000, product_data: { name: "Lekcja (smoke)" } } }],
      payment_intent_data: { transfer_group: `booking_${b.booking_id}`, metadata: { booking_id: b.booking_id } },
      metadata: { booking_id: b.booking_id },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: "http://localhost:3000/rezerwacja/sukces?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "http://localhost:3000/",
    });
    const methods = session.payment_method_types ?? [];
    check(`Stripe Checkout: sesja PLN utworzona (metody: ${methods.join(", ")})`, session.currency === "pln" && !!session.url);
    check("Stripe Checkout: BLIK dostępny", methods.includes("blik"), methods);
    check("Stripe Checkout: Przelewy24 dostępne", methods.includes("p24"), methods);
    await stripe.checkout.sessions.expire(session.id);

    try {
      // te same parametry co src/lib/stripe/connect.ts (Accounts v2, konfiguracja recipient)
      const account = await stripe.v2.core.accounts.create({
        contact_email: tutor.email,
        display_name: "Smoke Korepetytor",
        dashboard: "express",
        identity: { country: "pl", entity_type: "individual" },
        configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
        defaults: {
          currency: "pln",
          locales: ["pl-PL"],
          responsibilities: { fees_collector: "application_express", losses_collector: "application" },
        },
        include: ["configuration.recipient"],
      });
      stripeAccountId = account.id;
      const transfers = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
      const link = await stripe.v2.core.accountLinks.create({
        account: account.id,
        use_case: {
          type: "account_onboarding",
          account_onboarding: {
            configurations: ["recipient"],
            refresh_url: "http://localhost:3000/tutor/wyplaty?refresh=1",
            return_url: "http://localhost:3000/tutor/wyplaty?done=1",
          },
        },
      });
      check(`Stripe Connect (Accounts v2): konto PL, przelewy "${transfers}" do czasu formularza, link do onboardingu`, link.url.startsWith("https://") && transfers === "restricted");
    } catch (e) {
      check("Stripe Connect (Accounts v2)", false, (e as Error).message);
    }
  }
} finally {
  if (stripeAccountId && stripeKey) {
    await new Stripe(stripeKey).v2.core.accounts.close(stripeAccountId, { applied_configurations: ["recipient"] }).catch(() => {});
  }
  await admin.from("lessons").delete().eq("tutor_id", tutor.id);
  await admin.from("payments").delete().in("payer_id", [parent.id, other.id]);
  await admin.from("bookings").delete().eq("tutor_id", tutor.id);
  for (const u of [tutor, parent, other]) await admin.auth.admin.deleteUser(u.id);
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
