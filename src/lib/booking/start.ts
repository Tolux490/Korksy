import "server-only";
import { getAvailableSlots } from "@/lib/availability";
import type { CurrentUser } from "@/lib/auth";
import { type Duration, lessonPrice, packagePrice } from "@/lib/booking/pricing";
import { splitByAvailability, weeklyStarts } from "@/lib/booking/series";
import { BRAND_NAME } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { computeSplit, introActive } from "@/lib/money/split";
import { getSettings } from "@/lib/settings";
import { getStripe, stripeConfigured } from "@/lib/stripe/server";
import { ensureCustomer } from "@/lib/stripe/subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { toWarsaw } from "@/lib/warsaw-time";
import { walletBalance } from "@/lib/wallet";
import { isAppReturnUrl } from "./app-return";

export type BookingKind = "single" | "trial" | "series" | "package4" | "package8" | "from_package";

export interface StartBookingInput {
  tutorSlug: string;
  offeringId: string;
  studentId: string;
  start: string; // ISO UTC
  duration: Duration;
  mode: "online" | "at_tutor" | "at_student";
  kind: BookingKind;
  weeks?: number;
  seriesPayment?: "upfront" | "weekly";
  packageId?: string;
  address?: string;
  notes?: string;
  /** Zapłać saldem, jeśli wystarczy (pojedyncza lekcja i próbna). */
  useWallet?: boolean;
  /** Aplikacja mobilna: po płatności Stripe wraca tu (korksy://… albo exp://…), a nie na stronę www. */
  appReturnUrl?: string;
  /** Seria płatna co tydzień: true (domyślnie) = karta zapisana i pobierana 72 h przed; false = rodzic płaci sam do 24 h przed (BLIK itd.). */
  autoCharge?: boolean;
}

export type StartBookingResult = { ok: true; redirectTo: string; bookingId?: string } | { ok: false; error: string };

const DB_ERRORS: Record<string, string> = {
  trial_already_used: "Lekcja próbna u tego korepetytora została już wykorzystana.",
  student_not_owned: "Wybierz jedno ze swoich dzieci.",
  mode_not_offered: "Korepetytor nie prowadzi tego przedmiotu w wybranej formie.",
  duration_not_offered: "Korepetytor nie prowadzi lekcji o tej długości.",
  payer_not_allowed: "Rezerwować może tylko konto rodzica lub ucznia 18+.",
  tutor_not_bookable: "Ten korepetytor nie przyjmuje teraz rezerwacji.",
  start_in_past: "Ten termin już minął.",
  package_used_up: "Wszystkie lekcje z pakietu są już wykorzystane.",
  package_not_active: "Pakiet nie jest aktywny.",
  package_expires_before_lesson: "Pakiet wygasa przed tym terminem.",
  not_package_owner: "To nie Twój pakiet.",
  invalid_series_length: "Seria musi mieć co najmniej 2 wolne tygodnie.",
};

function dbError(error: { code?: string; message: string }): string {
  if (error.code === "23P01") return "Ktoś właśnie zarezerwował ten termin. Wybierz inny.";
  const known = Object.keys(DB_ERRORS).find((k) => error.message.includes(k));
  return known ? DB_ERRORS[known] : "Nie udało się zarezerwować. Spróbuj ponownie.";
}

/** Wolne sloty korepetytora w zakresie dni (do sprawdzenia terminów przed blokadą). */
async function freeSlots(tutorId: string, duration: Duration, fromIso: string, days: number): Promise<Set<string>> {
  const slots = await getAvailableSlots(tutorId, { durationMin: duration, fromDate: toWarsaw(new Date(fromIso)).date, days });
  return new Set((slots ?? []).flatMap((d) => d.slots));
}

/** Plan serii: wolne tygodnie (do rezerwacji) i zajęte (pokazywane rodzicowi przed płatnością). */
export async function planSeries(tutorId: string, start: string, weeks: number, duration: Duration) {
  const starts = weeklyStarts(start, weeks);
  return splitByAvailability(starts, await freeSlots(tutorId, duration, start, Math.min(62, weeks * 7)));
}

/**
 * Rezerwacja (SPEC.md "Rezerwacja (kolejność operacji)"):
 * cena z bazy → sprawdzenie wolnych terminów → blokada held (constraint rozstrzyga wyścig)
 * → sesja Stripe Checkout. Darmowa próbna i lekcja z pakietu: od razu confirmed, bez Stripe.
 */
export async function startBooking(user: CurrentUser, input: StartBookingInput): Promise<StartBookingResult> {
  const db = createAdminClient();
  const settings = await getSettings();
  const appReturnUrl = isAppReturnUrl(input.appReturnUrl) ? input.appReturnUrl : undefined;

  const { data: offering } = await db
    .from("tutor_offerings")
    .select("*, subject:subjects(name), tutor:tutors!inner(id, slug, display_name, status, plan, trial_price_pct, intro_started_at)")
    .eq("id", input.offeringId)
    .single();
  if (!offering || offering.tutor.slug !== input.tutorSlug || offering.tutor.status !== "active") {
    return { ok: false, error: "Nie znaleziono oferty tego korepetytora." };
  }
  const tutorId = offering.tutor.id;
  const description = `${offering.subject?.name ?? "Lekcja"}, ${input.duration} min, ${offering.tutor.display_name}`;
  const when = formatLessonTime(input.start);

  // wybrany termin musi być teraz wolny (nie tylko "nie kolidować")
  if (!(await freeSlots(tutorId, input.duration, input.start, 1)).has(new Date(input.start).toISOString())) {
    return { ok: false, error: "Ten termin nie jest już dostępny. Wybierz inny." };
  }

  // --- lekcja z opłaconego pakietu ---------------------------------------------
  if (input.kind === "from_package") {
    if (!input.packageId) return { ok: false, error: "Wybierz pakiet." };
    const { data, error } = await db.rpc("book_from_package", {
      p_package_id: input.packageId,
      p_payer_id: user.id,
      p_starts_at: input.start,
      p_mode: input.mode,
      p_address: input.address ?? "",
    });
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, redirectTo: `/panel/lekcje/${data}?nowa=1` };
  }

  // --- tryb bez płatności w aplikacji: rodzic płaci korepetytorowi bezpośrednio ------------
  if (!settings.online_payments) {
    if (input.kind !== "single" && input.kind !== "trial") {
      return { ok: false, error: "Na razie można rezerwować tylko pojedyncze lekcje." };
    }
    const type = input.kind;
    const price = lessonPrice(offering, input.duration, type, offering.tutor.trial_price_pct);
    if (price == null) return { ok: false, error: "Wybrana lekcja nie jest dostępna w cenniku." };
    const args = {
      p_payer_id: user.id,
      p_student_id: input.studentId,
      p_offering_id: input.offeringId,
      p_type: type,
      p_starts_at: input.start,
      p_duration_min: input.duration,
      p_mode: input.mode,
      p_notes: input.notes ?? "",
      p_address: input.address ?? "",
    };
    // darmowa próbna jak dotąd (nie ma czego płacić), płatna: potwierdzona od razu z płatnością u korepetytora
    const { data, error } =
      price === 0
        ? await db.rpc("create_booking_hold", { ...args, p_price: 0, p_platform_fee: 0, p_tutor_net: 0, p_hold_minutes: settings.hold_minutes, p_confirm_now: true })
        : await db.rpc("create_direct_booking", { ...args, p_price: price });
    if (error || !data?.[0]) return { ok: false, error: error ? dbError(error) : "Nie udało się zarezerwować." };
    return { ok: true, redirectTo: `/rezerwacja/sukces?rezerwacja=${data[0].booking_id}`, bookingId: data[0].booking_id };
  }

  if (!stripeConfigured() && !input.useWallet && !(input.kind === "trial" && offering.tutor.trial_price_pct === 0)) {
    return { ok: false, error: "Płatności są chwilowo niedostępne. Spróbuj później." };
  }

  // --- pakiet 4 / 8 (z pierwszą lekcją w wybranym terminie) ----------------------
  if (input.kind === "package4" || input.kind === "package8") {
    const lessons = input.kind === "package4" ? 4 : 8;
    const amount = packagePrice(offering, input.duration, lessons);
    if (amount == null) return { ok: false, error: "Korepetytor nie prowadzi lekcji o tej długości." };
    const { data, error } = await db.rpc("create_package_hold", {
      p_payer_id: user.id,
      p_student_id: input.studentId,
      p_offering_id: input.offeringId,
      p_lessons_total: lessons,
      p_starts_at: input.start,
      p_duration_min: input.duration,
      p_mode: input.mode,
      p_address: input.address ?? "",
      p_notes: input.notes ?? "",
      p_amount: amount,
      p_hold_minutes: settings.hold_minutes,
    });
    if (error || !data?.[0]) return { ok: false, error: error ? dbError(error) : "Nie udało się zarezerwować." };
    return checkoutOrRelease(user, data[0].booking_id, {
      paymentId: data[0].payment_id,
      lessonIds: [data[0].lesson_id],
      amount,
      name: `Pakiet ${lessons} lekcji: ${description}`,
      detail: `1. lekcja: ${when} · ważny ${settings.package_validity_days} dni`,
      sessionMinutes: settings.checkout_session_minutes,
      appReturnUrl,
      saveCard: false,
    });
  }

  // --- seria cotygodniowa ----------------------------------------------------------
  if (input.kind === "series") {
    const price = lessonPrice(offering, input.duration, "single", null);
    if (price == null) return { ok: false, error: "Korepetytor nie prowadzi lekcji o tej długości." };
    const { available } = await planSeries(tutorId, input.start, input.weeks ?? 4, input.duration);
    const seriesPayment = input.seriesPayment ?? "upfront";
    const { data, error } = await db.rpc("create_series_hold", {
      p_payer_id: user.id,
      p_student_id: input.studentId,
      p_offering_id: input.offeringId,
      p_starts: available,
      p_duration_min: input.duration,
      p_mode: input.mode,
      p_address: input.address ?? "",
      p_notes: input.notes ?? "",
      p_series_payment: seriesPayment,
      p_price: price,
      p_hold_minutes: settings.hold_minutes,
    });
    if (error || !data?.[0]) return { ok: false, error: error ? dbError(error) : "Nie udało się zarezerwować." };
    const upfront = seriesPayment === "upfront";
    const saveCard = !upfront && input.autoCharge !== false;
    return checkoutOrRelease(user, data[0].booking_id, {
      paymentId: data[0].payment_id,
      lessonIds: upfront ? data[0].lesson_ids : data[0].lesson_ids.slice(0, 1),
      amount: upfront ? price * available.length : price,
      name: upfront ? `Seria ${available.length} lekcji: ${description}` : `Lekcja 1 z ${available.length} (seria): ${description}`,
      detail: upfront
        ? `Co tydzień od ${when}`
        : saveCard
          ? `${when} · kolejne lekcje z zapisanej karty 72 h przed`
          : `${when} · kolejne lekcje opłacasz sam do 24 h przed każdą`,
      sessionMinutes: settings.checkout_session_minutes,
      appReturnUrl,
      saveCard,
    });
  }

  // --- pojedyncza / próbna ------------------------------------------------------------
  const type = input.kind === "trial" ? "trial" : "single";
  const price = lessonPrice(offering, input.duration, type, offering.tutor.trial_price_pct);
  if (price == null) return { ok: false, error: "Wybrana lekcja nie jest dostępna w cenniku." };

  const { data: link } = await db
    .from("tutor_students")
    .select("source")
    .eq("tutor_id", tutorId)
    .eq("student_id", input.studentId)
    .maybeSingle();
  const intro = introActive(offering.tutor.intro_started_at, settings.intro_offer);
  const split = computeSplit(price, offering.tutor.plan, link?.source ?? "marketplace", settings.fees, intro ? settings.stripe_fee_estimate : undefined);
  const freeTrial = type === "trial" && price === 0;

  const { data: held, error } = await db.rpc("create_booking_hold", {
    p_payer_id: user.id,
    p_student_id: input.studentId,
    p_offering_id: input.offeringId,
    p_type: type,
    p_starts_at: input.start,
    p_duration_min: input.duration,
    p_mode: input.mode,
    p_notes: input.notes ?? "",
    p_address: input.address ?? "",
    p_price: price,
    p_platform_fee: split.platformFee,
    p_tutor_net: split.tutorNet,
    p_hold_minutes: settings.hold_minutes,
    p_confirm_now: freeTrial,
  });
  if (error || !held?.[0]) return { ok: false, error: error ? dbError(error) : "Nie udało się zarezerwować." };
  if (freeTrial) return { ok: true, redirectTo: `/rezerwacja/sukces?rezerwacja=${held[0].booking_id}` };

  // saldo w aplikacji wystarcza: bez Stripe, lekcja potwierdzona od razu
  if (input.useWallet && (await walletBalance(user.id)) >= price) {
    const { error: walletError } = await db.rpc("wallet_pay_booking", { p_booking_id: held[0].booking_id, p_payer_id: user.id });
    if (!walletError) return { ok: true, redirectTo: `/rezerwacja/sukces?rezerwacja=${held[0].booking_id}` };
    console.error("Płatność saldem:", walletError);
  }

  return checkoutOrRelease(user, held[0].booking_id, {
    paymentId: held[0].payment_id!,
    lessonIds: [held[0].lesson_id],
    amount: price,
    name: `Lekcja${type === "trial" ? " próbna" : ""}: ${description}`,
    detail: when,
    sessionMinutes: settings.checkout_session_minutes,
    appReturnUrl,
    saveCard: false,
  });
}

/**
 * Dokąd Stripe wraca po płatności: strona www (zalogowany w przeglądarce) albo, z aplikacji,
 * /api/v1/checkout/return, który potwierdza płatność bez logowania i przekierowuje do aplikacji.
 */
function checkoutReturnUrls(appUrl: string, appReturnUrl: string | undefined, web: { success: string; cancel: string }) {
  if (!appReturnUrl) return { success_url: `${appUrl}${web.success}`, cancel_url: `${appUrl}${web.cancel}` };
  const back = `&r=${encodeURIComponent(appReturnUrl)}`;
  return {
    success_url: `${appUrl}/api/v1/checkout/return?session_id={CHECKOUT_SESSION_ID}${back}`,
    cancel_url: `${appUrl}/api/v1/checkout/return?cancelled=1${back}`,
  };
}

interface CheckoutArgs {
  paymentId: string;
  lessonIds: string[];
  amount: number;
  name: string;
  detail: string;
  sessionMinutes: number;
  /** Seria "co tydzień": zapis karty do obciążeń off-session (BLIK/P24 nie są wtedy oferowane). */
  saveCard: boolean;
  appReturnUrl?: string;
}

/** Sesja Checkout; gdy Stripe zawiedzie, blokada nie ma sensu — zwalniamy termin od razu. */
async function checkoutOrRelease(user: CurrentUser, bookingId: string, a: CheckoutArgs): Promise<StartBookingResult> {
  try {
    const stripe = getStripe();
    const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        currency: "pln",
        customer: await ensureCustomer(user.id, user.email),
        client_reference_id: bookingId,
        locale: "pl",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "pln",
              unit_amount: a.amount,
              product_data: { name: a.name, description: `${a.detail} · ${BRAND_NAME}` },
            },
          },
        ],
        payment_intent_data: {
          transfer_group: `booking_${bookingId}`,
          metadata: { booking_id: bookingId },
          ...(a.saveCard ? { setup_future_usage: "off_session" as const } : {}),
        },
        metadata: { booking_id: bookingId, lesson_ids: a.lessonIds.join(",").slice(0, 490) },
        // Stripe wymaga ≥ 30 min; +1 min zapasu. Blokada held trwa dłużej (settings.hold_minutes).
        expires_at: Math.floor(Date.now() / 1000) + a.sessionMinutes * 60 + 60,
        ...checkoutReturnUrls(appUrl, a.appReturnUrl, {
          success: `/rezerwacja/sukces?session_id={CHECKOUT_SESSION_ID}`,
          cancel: `/rezerwacja/anulowano?rezerwacja=${bookingId}`,
        }),
      },
      { idempotencyKey: `checkout_${bookingId}` },
    );
    await createAdminClient().from("payments").update({ stripe_checkout_session_id: session.id }).eq("id", a.paymentId);
    if (!session.url) throw new Error("Checkout bez URL");
    return { ok: true, redirectTo: session.url, bookingId };
  } catch (e) {
    await createAdminClient().rpc("fail_booking_payment", { p_booking_id: bookingId, p_reason: "checkout_create_failed" });
    console.error("Stripe checkout:", e);
    return { ok: false, error: "Nie udało się otworzyć płatności. Spróbuj ponownie za chwilę." };
  }
}

/** Opłata lekcji z serii saldem (gdy wystarcza). */
export async function payLessonWithWallet(user: CurrentUser, lessonId: string): Promise<StartBookingResult> {
  const { data, error } = await createAdminClient().rpc("wallet_pay_lesson", { p_lesson_id: lessonId, p_payer_id: user.id });
  if (error) {
    if (error.message.includes("insufficient_balance")) return { ok: false, error: "Na saldzie jest za mało pieniędzy na tę lekcję." };
    return { ok: false, error: "Nie udało się zapłacić saldem. Spróbuj kartą." };
  }
  if (data === "conflict") return { ok: false, error: "Ten termin jest już zajęty. Pieniądze wróciły na saldo." };
  return { ok: true, redirectTo: `/panel/lekcje/${lessonId}` };
}

/** "Opłać" jedną lekcję serii (brak zapisanej karty albo nieudane obciążenie). */
export async function payLessonNow(user: CurrentUser, lessonId: string, appReturnUrl?: string): Promise<StartBookingResult> {
  const db = createAdminClient();
  const { data: lesson } = await db
    .from("lessons")
    .select("id, status, price, starts_at, booking_id, booking:bookings!lessons_booking_id_fkey(payer_id, offering:tutor_offerings(subject:subjects(name)))")
    .eq("id", lessonId)
    .single();
  if (!lesson || lesson.booking?.payer_id !== user.id) return { ok: false, error: "Nie znaleziono lekcji." };
  if (lesson.status !== "scheduled") return { ok: false, error: "Ta lekcja nie czeka na płatność." };

  const { data: paymentId, error } = await db.rpc("create_lesson_payment", { p_lesson_id: lessonId });
  if (error) return { ok: false, error: "Nie udało się przygotować płatności." };

  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const session = await getStripe().checkout.sessions.create(
    {
      mode: "payment",
      currency: "pln",
      customer: await ensureCustomer(user.id, user.email),
      locale: "pl",
      client_reference_id: lesson.booking_id,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "pln",
            unit_amount: lesson.price,
            product_data: {
              name: `Lekcja z serii: ${lesson.booking?.offering?.subject?.name ?? "lekcja"}`,
              description: formatLessonTime(lesson.starts_at),
            },
          },
        },
      ],
      payment_intent_data: { transfer_group: `booking_${lesson.booking_id}`, metadata: { lesson_id: lessonId } },
      metadata: { kind: "series_lesson", lesson_id: lessonId, booking_id: lesson.booking_id },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      ...checkoutReturnUrls(appUrl, isAppReturnUrl(appReturnUrl) ? appReturnUrl : undefined, {
        success: `/rezerwacja/sukces?session_id={CHECKOUT_SESSION_ID}`,
        cancel: `/panel/lekcje/${lessonId}`,
      }),
    },
    { idempotencyKey: `checkout_lesson_${paymentId}` },
  );
  await db.from("payments").update({ stripe_checkout_session_id: session.id }).eq("id", paymentId as string);
  return { ok: true, redirectTo: session.url! };
}
