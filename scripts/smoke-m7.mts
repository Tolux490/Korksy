/**
 * Test dymny M7 na prawdziwym Supabase + Stripe (tryb testowy):
 *  - kryterium etapu: numer telefonu w czacie jest ukryty przed 1. opłaconą lekcją, a po niej widoczny,
 *  - opinia po odbytej lekcji → średnia korepetytora; opinia z numerem telefonu odrzucona,
 *  - notatka z lekcji i potwierdzenie rezerwacji → kolejka e-maili (+ render szablonu),
 *  - opcjonalnie: /api/cron/send-notifications, gdy działa `npm run dev` i jest CRON_SECRET.
 *
 *   npx tsx scripts/smoke-m7.mts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import Stripe from "stripe";
import type { Database } from "../src/lib/database.types";
import { maskContactInfo } from "../src/lib/contact-info";
import { renderEmail } from "../src/lib/notifications/templates";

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

const PHONE_MESSAGE = "Dzień dobry, proszę o kontakt: 600 123 456";
const tutorId = await user("Smoke Czat", "tutor");
const parentId = await user("Smoke Rodzic", "parent");

try {
  await admin.from("tutors").update({ status: "active", payouts_enabled: true, min_notice_h: 0 }).eq("id", tutorId);
  const { data: offering } = await admin
    .from("tutor_offerings")
    .insert({ tutor_id: tutorId, subject_id: 1, levels: ["liceum"], modes: ["online"], price_60: 8000 })
    .select("id")
    .single();
  const { data: child } = await admin.from("students").insert({ parent_id: parentId, first_name: "Ala", level: "liceum" }).select("id").single();

  /** Ta sama ścieżka co src/lib/chat.ts sendMessage (tamten moduł jest server-only). */
  async function send(conversationId: string, senderId: string, body: string) {
    const { data: conv } = await admin.from("conversations").select("contact_unlocked").eq("id", conversationId).single();
    const { text, masked } = conv!.contact_unlocked ? { text: body, masked: false } : maskContactInfo(body);
    const { data: id, error } = await admin.rpc("post_message", { p_conversation_id: conversationId, p_sender_id: senderId, p_body: text, p_masked: masked });
    if (error) throw error;
    return (await admin.from("messages").select("body, is_masked").eq("id", id!).single()).data!;
  }

  // --- czat przed 1. lekcją ----------------------------------------------------------
  const { data: conversationId, error: convError } = await admin.rpc("get_or_create_conversation", { p_tutor_id: tutorId, p_payer_id: parentId });
  if (convError) throw convError;
  const before = await send(conversationId!, parentId, PHONE_MESSAGE);
  check(`przed 1. lekcją numer ukryty: „${before.body}”`, !before.body.includes("600") && before.is_masked);
  const tutorReply = await send(conversationId!, tutorId, "Mój mail to anna.k@gmail.com");
  check("przed 1. lekcją e-mail korepetytora też ukryty", !tutorReply.body.includes("@gmail") && tutorReply.is_masked);

  // --- opłacona lekcja (karta testowa Stripe) ------------------------------------------
  const start = new Date(Date.now() + 72 * 3_600_000);
  start.setUTCSeconds(0, 0);
  const { data: holdRows, error: holdError } = await admin.rpc("create_booking_hold", {
    p_payer_id: parentId, p_student_id: child!.id, p_offering_id: offering!.id, p_type: "single", p_starts_at: start.toISOString(),
    p_duration_min: 60, p_mode: "online", p_notes: "", p_address: "", p_price: 8000, p_platform_fee: 1200, p_tutor_net: 6800, p_hold_minutes: 35,
  });
  if (holdError) throw holdError;
  const hold = holdRows![0];
  const pi = await stripe.paymentIntents.create({ amount: 8000, currency: "pln", payment_method: "pm_card_visa", payment_method_types: ["card"], confirm: true });
  await admin.rpc("confirm_booking_payment", {
    p_booking_id: hold.booking_id, p_session_id: `cs_smoke_${hold.booking_id}`, p_payment_intent_id: pi.id,
    p_charge_id: String(pi.latest_charge), p_method: "card", p_amount: 8000,
  });

  const after = await send(conversationId!, parentId, PHONE_MESSAGE);
  check(`po opłaconej lekcji numer widoczny: „${after.body}”`, after.body === PHONE_MESSAGE && !after.is_masked);

  // --- powiadomienia o rezerwacji ------------------------------------------------------
  const { data: queued } = await admin.from("notifications").select("user_id, type, payload").in("user_id", [tutorId, parentId]);
  const types = (queued ?? []).map((n) => n.type).sort();
  check(`kolejka e-maili po płatności: ${types.join(", ")}`, types.includes("booking_confirmed") && types.includes("booking_confirmed_tutor"));
  const confirmed = queued?.find((n) => n.type === "booking_confirmed");
  const email = renderEmail("booking_confirmed", {
    appUrl: "http://localhost:3000", recipientName: "Smoke", recipientIsTutor: false,
    lessonId: (confirmed?.payload as { lesson_id?: string })?.lesson_id, startsAt: start.toISOString(), subject: "Matematyka", tutorName: "Smoke C.",
  });
  check(`szablon e-maila: „${email?.subject}”`, !!email?.subject.startsWith("Lekcja zarezerwowana") && !!email?.attachIcs);

  // --- lekcja się odbyła → notatka → opinia ------------------------------------------------
  await admin.from("lessons").update({ starts_at: new Date(Date.now() - 2 * 3_600_000).toISOString(), ends_at: new Date(Date.now() - 3_600_000).toISOString() }).eq("id", hold.lesson_id);
  const mark = await admin.rpc("mark_lesson_outcome", { p_lesson_id: hold.lesson_id, p_actor_id: tutorId, p_outcome: "attended" });
  check("lekcja oznaczona jako odbyta", !mark.error, mark.error);

  await admin.from("lesson_notes").insert({ lesson_id: hold.lesson_id, topic: "Funkcja kwadratowa", homework: "zad. 1–5", progress: 4 });
  const { data: noteNotif } = await admin.from("notifications").select("id").eq("user_id", parentId).eq("type", "lesson_note");
  check("notatka z lekcji → powiadomienie dla rodzica", (noteNotif ?? []).length === 1);

  const withPhone = await admin.rpc("submit_review", { p_lesson_id: hold.lesson_id, p_author_id: parentId, p_rating: 5, p_text: "Super, dzwońcie 600123456" });
  check("opinia z numerem telefonu odrzucona", !!withPhone.error);
  const review = await admin.rpc("submit_review", { p_lesson_id: hold.lesson_id, p_author_id: parentId, p_rating: 4, p_text: "Konkretnie i cierpliwie." });
  check("opinia po odbytej lekcji zapisana", !review.error, review.error);
  const { data: t } = await admin.from("tutors").select("rating_avg, rating_count").eq("id", tutorId).single();
  check(`średnia korepetytora: ${t?.rating_avg} (${t?.rating_count})`, Number(t?.rating_avg) === 4 && t?.rating_count === 1);
  const second = await admin.rpc("submit_review", { p_lesson_id: hold.lesson_id, p_author_id: parentId, p_rating: 1, p_text: "" });
  check("druga opinia do tej samej lekcji odrzucona", !!second.error);

  // --- wysyłka przez endpoint (opcjonalnie) ---------------------------------------------------
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  if (process.env.CRON_SECRET) {
    const res = await fetch(`${appUrl}/api/cron/send-notifications`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    }).catch(() => null);
    if (res?.ok) {
      const { data: sent } = await admin.from("notifications").select("type, sent_via, error").eq("user_id", parentId).eq("type", "booking_confirmed").single();
      check(`endpoint wysyłki: booking_confirmed → ${sent?.sent_via}${sent?.error ? ` (${sent.error})` : ""}`, !!sent?.sent_via && !sent.error);
    } else {
      console.log(`– pominięto wysyłkę przez endpoint (serwer ${appUrl} nie odpowiada: ${res?.status ?? "brak połączenia"})`);
    }
  } else {
    console.log("– pominięto wysyłkę przez endpoint (brak CRON_SECRET w .env.local)");
  }

  await stripe.refunds.create({ payment_intent: pi.id }).catch(() => {});
} finally {
  const { data: lessons } = await admin.from("lessons").select("id").eq("tutor_id", tutorId);
  const ids = (lessons ?? []).map((l) => l.id);
  await admin.from("reviews").delete().eq("tutor_id", tutorId);
  await admin.from("payments").update({ lesson_id: null }).eq("payer_id", parentId);
  await admin.from("lessons").delete().in("id", ids);
  await admin.from("payments").delete().eq("payer_id", parentId);
  await admin.from("bookings").delete().eq("tutor_id", tutorId);
  await admin.from("conversations").delete().eq("tutor_id", tutorId);
  for (const id of [tutorId, parentId]) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.log(`(sprzątanie: ${error.message})`);
  }
}

console.log(failures ? `\n${failures} błędów` : "\nWszystko działa.");
process.exit(failures ? 1 : 0);
