import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyCheckoutSession, type CheckoutSessionLike, handleStripeEvent, type LessonOutcome, type PaymentDeps } from "./payment-events";

function fakeDeps(outcomes: LessonOutcome[] = [{ lessonId: "l1", outcome: "confirmed" }]) {
  const processed = new Set<string>();
  const deps = {
    isEventProcessed: vi.fn(async (id: string) => processed.has(id)),
    markEventProcessed: vi.fn(async (id: string) => void processed.add(id)),
    retrievePayment: vi.fn(async () => ({ chargeId: "ch_1", method: "blik", paymentMethodId: null as string | null })),
    confirmPayment: vi.fn(async () => outcomes),
    confirmLessonPayment: vi.fn(async (): Promise<LessonOutcome["outcome"]> => "confirmed"),
    failLessonPayment: vi.fn(async () => {}),
    refreshSubscription: vi.fn(async () => {}),
    refundLesson: vi.fn(async () => {}),
    extendHold: vi.fn(async () => {}),
    failPayment: vi.fn(async () => {}),
    refreshConnectedAccount: vi.fn(async () => {}),
    flagChargeDispute: vi.fn(async () => {}),
    asyncHoldHours: 24,
  } satisfies PaymentDeps;
  return deps;
}

const session = (over: Partial<CheckoutSessionLike> = {}): CheckoutSessionLike => ({
  id: "cs_1",
  status: "complete",
  payment_status: "paid",
  payment_intent: "pi_1",
  amount_total: 8000,
  client_reference_id: "b1",
  metadata: { booking_id: "b1" },
  ...over,
});

describe("applyCheckoutSession", () => {
  let deps: ReturnType<typeof fakeDeps>;
  beforeEach(() => {
    deps = fakeDeps();
  });

  it("opłacona sesja: potwierdza z id płatności, ładunku i metodą (BLIK)", async () => {
    const result = await applyCheckoutSession(session(), deps);
    expect(result).toEqual({ state: "confirmed", bookingId: "b1", lessons: [{ lessonId: "l1", outcome: "confirmed" }] });
    expect(deps.confirmPayment).toHaveBeenCalledWith({
      bookingId: "b1",
      sessionId: "cs_1",
      paymentIntentId: "pi_1",
      chargeId: "ch_1",
      method: "blik",
      amount: 8000,
      paymentMethodId: null,
    });
    expect(deps.refundLesson).not.toHaveBeenCalled();
  });

  it("payment_intent jako obiekt (expand) też działa", async () => {
    await applyCheckoutSession(session({ payment_intent: { id: "pi_obj" } }), deps);
    expect(deps.retrievePayment).toHaveBeenCalledWith("pi_obj");
  });

  it("spóźniona płatność za zajęty termin: automatyczny zwrot", async () => {
    deps = fakeDeps([{ lessonId: "l1", outcome: "conflict" }]);
    const result = await applyCheckoutSession(session(), deps);
    expect(result).toEqual({ state: "conflict", bookingId: "b1", refunded: ["l1"] });
    expect(deps.refundLesson).toHaveBeenCalledWith({ lessonId: "l1", paymentIntentId: "pi_1", reason: "late_payment_slot_taken" });
  });

  it("płatność asynchroniczna w toku (P24): przedłuża blokadę", async () => {
    const result = await applyCheckoutSession(session({ payment_status: "unpaid" }), deps);
    expect(result).toEqual({ state: "pending", bookingId: "b1" });
    expect(deps.extendHold).toHaveBeenCalledWith("b1", 24);
    expect(deps.confirmPayment).not.toHaveBeenCalled();
  });

  it("sesja otwarta (użytkownik wrócił bez płacenia): nic nie zmienia", async () => {
    const result = await applyCheckoutSession(session({ status: "open", payment_status: "unpaid" }), deps);
    expect(result.state).toBe("pending");
    expect(deps.extendHold).not.toHaveBeenCalled();
  });

  it("sesja wygasła: zwalnia termin", async () => {
    const result = await applyCheckoutSession(session({ status: "expired", payment_status: "unpaid" }), deps);
    expect(result.state).toBe("failed");
    expect(deps.failPayment).toHaveBeenCalledWith("b1", "checkout_expired");
  });

  it("sesja bez booking_id (np. abonament Pro w M6) jest pomijana", async () => {
    expect(await applyCheckoutSession(session({ metadata: {}, client_reference_id: null }), deps)).toEqual({ state: "ignored" });
  });
});

describe("płatność za lekcję serii (link „Opłać”)", () => {
  const lessonSession = (over: Partial<CheckoutSessionLike> = {}) =>
    session({ metadata: { kind: "series_lesson", lesson_id: "l7", booking_id: "b1" }, ...over });

  it("opłacona: potwierdza tę jedną lekcję, nie całą rezerwację", async () => {
    const deps = fakeDeps();
    const result = await applyCheckoutSession(lessonSession(), deps);
    expect(result).toEqual({ state: "confirmed", bookingId: "b1", lessons: [{ lessonId: "l7", outcome: "confirmed" }] });
    expect(deps.confirmLessonPayment).toHaveBeenCalledWith(expect.objectContaining({ lessonId: "l7", paymentIntentId: "pi_1" }));
    expect(deps.confirmPayment).not.toHaveBeenCalled();
  });

  it("termin zajęty w międzyczasie: zwrot", async () => {
    const deps = fakeDeps();
    deps.confirmLessonPayment.mockResolvedValueOnce("conflict");
    expect((await applyCheckoutSession(lessonSession(), deps)).state).toBe("conflict");
    expect(deps.refundLesson).toHaveBeenCalledWith(expect.objectContaining({ lessonId: "l7" }));
  });

  it("wygasła sesja: płatność za lekcję oznaczona jako nieudana", async () => {
    const deps = fakeDeps();
    await applyCheckoutSession(lessonSession({ status: "expired", payment_status: "unpaid" }), deps);
    expect(deps.failLessonPayment).toHaveBeenCalledWith("l7");
  });

  it("seria co tydzień: zapisana karta trafia do potwierdzenia rezerwacji", async () => {
    const deps = fakeDeps();
    deps.retrievePayment.mockResolvedValueOnce({ chargeId: "ch_1", method: "card", paymentMethodId: "pm_saved" });
    await applyCheckoutSession(session(), deps);
    expect(deps.confirmPayment).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: "pm_saved" }));
  });

  it("sesja abonamentu Pro nie jest rezerwacją", async () => {
    const deps = fakeDeps();
    expect(await applyCheckoutSession(session({ metadata: { kind: "pro_subscription" } }), deps)).toEqual({ state: "ignored" });
  });
});

describe("handleStripeEvent", () => {
  it("zdarzenia subskrypcji odświeżają plan korepetytora", async () => {
    const deps = fakeDeps();
    for (const type of ["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"]) {
      await handleStripeEvent({ id: `evt_${type}`, type, data: { object: { id: "sub_1" } } }, deps);
    }
    expect(deps.refreshSubscription).toHaveBeenCalledTimes(3);
  });

  it("to samo zdarzenie drugi raz = duplikat, bez skutków", async () => {
    const deps = fakeDeps();
    const event = { id: "evt_1", type: "checkout.session.completed", data: { object: session() } };
    expect(await handleStripeEvent(event, deps)).toBe("processed");
    expect(await handleStripeEvent(event, deps)).toBe("duplicate");
    expect(deps.confirmPayment).toHaveBeenCalledTimes(1);
  });

  it("błąd przetwarzania nie oznacza zdarzenia jako obsłużonego (Stripe je ponowi)", async () => {
    const deps = fakeDeps();
    deps.confirmPayment.mockRejectedValueOnce(new Error("db down"));
    const event = { id: "evt_2", type: "checkout.session.completed", data: { object: session() } };
    await expect(handleStripeEvent(event, deps)).rejects.toThrow("db down");
    expect(deps.markEventProcessed).not.toHaveBeenCalled();
    expect(await handleStripeEvent(event, deps)).toBe("processed");
  });

  it("async_payment_failed zwalnia termin", async () => {
    const deps = fakeDeps();
    await handleStripeEvent({ id: "evt_3", type: "checkout.session.async_payment_failed", data: { object: session() } }, deps);
    expect(deps.failPayment).toHaveBeenCalledWith("b1", "async_payment_failed");
  });

  it("account.updated odświeża status wypłat korepetytora ze Stripe", async () => {
    const deps = fakeDeps();
    await handleStripeEvent({ id: "evt_4", type: "account.updated", data: { object: { id: "acct_1" } } }, deps);
    expect(deps.refreshConnectedAccount).toHaveBeenCalledWith("acct_1");
  });

  it("charge.dispute.created oznacza płatność dla admina", async () => {
    const deps = fakeDeps();
    await handleStripeEvent({ id: "evt_5", type: "charge.dispute.created", data: { object: { charge: "ch_9" } } }, deps);
    expect(deps.flagChargeDispute).toHaveBeenCalledWith("ch_9");
  });

  it("nieobsługiwane zdarzenia są potwierdzane jako ignorowane", async () => {
    const deps = fakeDeps();
    expect(await handleStripeEvent({ id: "evt_6", type: "customer.created", data: { object: {} } }, deps)).toBe("ignored");
    expect(deps.markEventProcessed).toHaveBeenCalledWith("evt_6", "customer.created");
  });
});
