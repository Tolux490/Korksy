/**
 * Obsługa wyników płatności (SPEC.md "Webhooki"). Wspólna dla webhooka Stripe
 * i strony powrotu z Checkout — obie ścieżki są idempotentne, więc kolejność
 * i duplikaty zdarzeń nie mają znaczenia.
 *
 * Zależności (baza, Stripe) są wstrzykiwane — logika jest testowana na atrapach
 * (payment-events.test.ts), a produkcyjne implementacje są w adapters.ts.
 */

export interface CheckoutSessionLike {
  id: string;
  status: string | null; // "open" | "complete" | "expired"
  payment_status: string; // "paid" | "unpaid" | "no_payment_required"
  payment_intent: string | { id: string } | null;
  amount_total: number | null;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
}


export interface StripeEventLike {
  id: string;
  type: string;
  data: { object: unknown };
}

export type LessonOutcome = { lessonId: string; outcome: "confirmed" | "already" | "conflict" };

export interface PaymentDeps {
  isEventProcessed(eventId: string): Promise<boolean>;
  markEventProcessed(eventId: string, type: string): Promise<void>;
  retrievePayment(paymentIntentId: string): Promise<{ chargeId: string | null; method: string | null; paymentMethodId: string | null }>;
  confirmPayment(args: {
    bookingId: string;
    sessionId: string;
    paymentIntentId: string;
    chargeId: string | null;
    method: string | null;
    amount: number;
    /** Zapisana karta — tylko dla serii płaconej co tydzień (SQL zapisze ją na rezerwacji). */
    paymentMethodId: string | null;
  }): Promise<LessonOutcome[]>;
  /** Płatność za jedną lekcję serii (link "Opłać" albo obciążenie karty). */
  confirmLessonPayment(args: {
    lessonId: string;
    sessionId: string | null;
    paymentIntentId: string;
    chargeId: string | null;
    method: string | null;
    amount: number;
  }): Promise<LessonOutcome["outcome"]>;
  failLessonPayment(lessonId: string): Promise<void>;
  /** Pełny zwrot za lekcję, której terminu nie da się już dać (spóźniona płatność). */
  refundLesson(args: { lessonId: string; paymentIntentId: string; reason: string }): Promise<void>;
  extendHold(bookingId: string, hours: number): Promise<void>;
  failPayment(bookingId: string, reason: string): Promise<void>;
  /** Pobiera aktualny status konta korepetytora ze Stripe (Accounts v2) i zapisuje w tutors. */
  refreshConnectedAccount(accountId: string): Promise<void>;
  /** Abonament Pro korepetytora: pobiera stan subskrypcji ze Stripe i ustawia tutors.plan. */
  refreshSubscription(subscriptionId: string): Promise<void>;
  flagChargeDispute(chargeId: string): Promise<void>;
  asyncHoldHours: number;
}

export type CheckoutResult =
  | { state: "confirmed"; bookingId: string; lessons: LessonOutcome[] }
  | { state: "conflict"; bookingId: string; refunded: string[] }
  | { state: "pending"; bookingId: string }
  | { state: "failed"; bookingId: string }
  | { state: "ignored" };

export type LessonPaymentResult = { state: "confirmed" | "conflict" | "pending" | "failed"; lessonId: string };

function bookingIdOf(session: CheckoutSessionLike): string | null {
  return session.metadata?.booking_id ?? session.client_reference_id ?? null;
}

function paymentIntentIdOf(session: CheckoutSessionLike): string | null {
  return typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
}

/** Sesja Checkout za jedną lekcję serii (metadata.kind = "series_lesson"). */
export async function applyLessonCheckoutSession(session: CheckoutSessionLike, deps: PaymentDeps): Promise<LessonPaymentResult> {
  const lessonId = session.metadata!.lesson_id;
  if (session.status === "expired") {
    await deps.failLessonPayment(lessonId);
    return { state: "failed", lessonId };
  }
  if (session.payment_status !== "paid") return { state: "pending", lessonId };
  const paymentIntentId = paymentIntentIdOf(session);
  if (!paymentIntentId) throw new Error(`Opłacona sesja ${session.id} bez payment_intent`);
  const { chargeId, method } = await deps.retrievePayment(paymentIntentId);
  const outcome = await deps.confirmLessonPayment({
    lessonId,
    sessionId: session.id,
    paymentIntentId,
    chargeId,
    method,
    amount: session.amount_total ?? 0,
  });
  if (outcome === "conflict") {
    await deps.refundLesson({ lessonId, paymentIntentId, reason: "late_payment_slot_taken" });
    return { state: "conflict", lessonId };
  }
  return { state: "confirmed", lessonId };
}

export async function applyCheckoutSession(session: CheckoutSessionLike, deps: PaymentDeps): Promise<CheckoutResult> {
  if (session.metadata?.kind === "series_lesson" && session.metadata.lesson_id) {
    const r = await applyLessonCheckoutSession(session, deps);
    const bookingId = session.metadata.booking_id ?? "";
    if (r.state === "confirmed") return { state: "confirmed", bookingId, lessons: [{ lessonId: r.lessonId, outcome: "confirmed" }] };
    if (r.state === "conflict") return { state: "conflict", bookingId, refunded: [r.lessonId] };
    return { state: r.state, bookingId };
  }
  if (session.metadata?.kind === "pro_subscription") return { state: "ignored" };
  const bookingId = bookingIdOf(session);
  if (!bookingId) return { state: "ignored" };

  if (session.status === "expired") {
    await deps.failPayment(bookingId, "checkout_expired");
    return { state: "failed", bookingId };
  }

  if (session.payment_status === "paid") {
    const paymentIntentId = paymentIntentIdOf(session);
    if (!paymentIntentId) throw new Error(`Opłacona sesja ${session.id} bez payment_intent`);
    const { chargeId, method, paymentMethodId } = await deps.retrievePayment(paymentIntentId);
    const lessons = await deps.confirmPayment({
      bookingId,
      sessionId: session.id,
      paymentIntentId,
      chargeId,
      method,
      amount: session.amount_total ?? 0,
      paymentMethodId,
    });
    const conflicts = lessons.filter((l) => l.outcome === "conflict").map((l) => l.lessonId);
    for (const lessonId of conflicts) {
      await deps.refundLesson({ lessonId, paymentIntentId, reason: "late_payment_slot_taken" });
    }
    return conflicts.length && conflicts.length === lessons.length
      ? { state: "conflict", bookingId, refunded: conflicts }
      : { state: "confirmed", bookingId, lessons };
  }

  // Checkout zakończony, ale płatność asynchroniczna (np. przelew P24) jeszcze w toku
  if (session.status === "complete") {
    await deps.extendHold(bookingId, deps.asyncHoldHours);
  }
  return { state: "pending", bookingId };
}

/** Webhook: POST /api/stripe/webhook (po weryfikacji podpisu). */
export async function handleStripeEvent(event: StripeEventLike, deps: PaymentDeps): Promise<"processed" | "duplicate" | "ignored"> {
  if (await deps.isEventProcessed(event.id)) return "duplicate";

  let handled = true;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.expired":
      await applyCheckoutSession(event.data.object as CheckoutSessionLike, deps);
      break;
    case "checkout.session.async_payment_failed": {
      const bookingId = bookingIdOf(event.data.object as CheckoutSessionLike);
      if (bookingId) await deps.failPayment(bookingId, "async_payment_failed");
      break;
    }
    case "account.updated":
      await deps.refreshConnectedAccount((event.data.object as { id: string }).id);
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await deps.refreshSubscription((event.data.object as { id: string }).id);
      break;
    case "charge.dispute.created": {
      const charge = (event.data.object as { charge: string | { id: string } }).charge;
      await deps.flagChargeDispute(typeof charge === "string" ? charge : charge.id);
      break;
    }
    default:
      handled = false;
  }

  // Oznaczamy dopiero po przetworzeniu: błąd = Stripe ponowi zdarzenie, a funkcje są idempotentne.
  await deps.markEventProcessed(event.id, event.type);
  return handled ? "processed" : "ignored";
}
