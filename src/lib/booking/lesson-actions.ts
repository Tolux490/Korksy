import "server-only";
import { getAvailableSlots } from "@/lib/availability";
import type { CurrentUser } from "@/lib/auth";
import { type CancelledBy, type CancellationDecision, decideCancellation } from "@/lib/booking/cancellation";
import { getStripe } from "@/lib/stripe/server";
import { creditLessonToWallet } from "@/lib/wallet";
import { createAdminClient } from "@/lib/supabase/admin";
import { toWarsaw } from "@/lib/warsaw-time";

type Result = { ok: true; message: string } | { ok: false; error: string };

const DB_ERRORS: Record<string, string> = {
  not_lesson_payer: "To nie jest Twoja lekcja.",
  not_lesson_tutor: "To nie jest Twoja lekcja.",
  lesson_started: "Lekcja już się zaczęła.",
  lesson_not_cancellable: "Tej lekcji nie można już odwołać.",
  lesson_not_started: "Lekcję można oznaczyć dopiero po jej rozpoczęciu.",
  lesson_not_confirmed: "Ta lekcja jest już oznaczona.",
  dispute_window_closed: "Od lekcji minęło już 48 h, więc nie można jej zgłosić.",
  lesson_not_disputable: "Tej lekcji nie można zgłosić.",
  free_lesson_not_disputable: "Bezpłatnej lekcji nie można zgłosić.",
  direct_payment_not_disputable: "Za tę lekcję płaci się bezpośrednio korepetytorowi, więc ewentualny zwrot ustalacie między sobą. Jeśli coś było nie w porządku, napisz do nas.",
  reschedule_one_pending: "Czekasz już na odpowiedź w sprawie innego terminu.",
  lesson_not_reschedulable: "Tej lekcji nie można już przenieść.",
  request_not_pending: "Ta prośba została już rozpatrzona.",
};

function dbError(error: { code?: string; message: string }): string {
  if (error.code === "23P01") return "Ten termin jest już zajęty.";
  const key = Object.keys(DB_ERRORS).find((k) => error.message.includes(k));
  return key ? DB_ERRORS[key] : "Coś poszło nie tak. Spróbuj ponownie.";
}

async function loadLesson(lessonId: string) {
  const { data } = await createAdminClient()
    .from("lessons")
    .select(
      "id, tutor_id, student_id, starts_at, ends_at, status, price, payment_id, booking_id, package_purchase_id, student:students(parent_id), tutor:tutors(cancellation_window_h, stripe_account_id, payouts_enabled), payment:payments!lessons_payment_id_fkey(stripe_payment_intent_id, stripe_charge_id, method), booking:bookings!lessons_booking_id_fkey(pay_direct)",
    )
    .eq("id", lessonId)
    .maybeSingle();
  return data;
}

/** Zwrot za lekcję w Stripe + zapis w refunds i statusie płatności. Idempotentny (klucz per lekcja i powód). */
export async function refundLessonPayment(lessonId: string, amount: number, reason: string): Promise<void> {
  const db = createAdminClient();
  const lesson = await loadLesson(lessonId);
  // lekcja opłacona saldem: pieniądze wracają na saldo (nie ma czego zwracać w Stripe)
  if (lesson?.payment?.method === "wallet") {
    await creditLessonToWallet(lessonId, amount, reason);
    return;
  }
  const intent = lesson?.payment?.stripe_payment_intent_id;
  if (!lesson?.payment_id || !intent || amount <= 0) return;

  const refund = await getStripe().refunds.create(
    { payment_intent: intent, amount, metadata: { lesson_id: lessonId, reason } },
    { idempotencyKey: `refund_${lessonId}_${reason}` },
  );
  await db
    .from("refunds")
    .upsert(
      { payment_id: lesson.payment_id, lesson_id: lessonId, amount, stripe_refund_id: refund.id, reason },
      { onConflict: "stripe_refund_id", ignoreDuplicates: true },
    );
  const [{ data: payment }, { data: refunds }] = await Promise.all([
    db.from("payments").select("amount").eq("id", lesson.payment_id).single(),
    db.from("refunds").select("amount").eq("payment_id", lesson.payment_id),
  ]);
  const refunded = (refunds ?? []).reduce((sum, r) => sum + r.amount, 0);
  await db
    .from("payments")
    .update({ status: refunded >= (payment?.amount ?? 0) ? "refunded" : "partially_refunded" })
    .eq("id", lesson.payment_id);
}

/** Pierwsza lekcja ucznia z tym korepetytorem (wyjątek 2 h w zasadach odwołań). */
async function isFirstLessonWithTutor(lesson: { id: string; tutor_id: string; student_id: string; starts_at: string }) {
  const { count } = await createAdminClient()
    .from("lessons")
    .select("id", { count: "exact", head: true })
    .eq("tutor_id", lesson.tutor_id)
    .eq("student_id", lesson.student_id)
    .in("status", ["confirmed", "completed", "paid_out", "disputed"])
    .lt("starts_at", lesson.starts_at);
  return (count ?? 0) === 0;
}

/** Podgląd decyzji (komunikat na ekranie) — ta sama funkcja co przy faktycznym odwołaniu. */
export async function previewCancellation(lessonId: string, by: CancelledBy): Promise<CancellationDecision | null> {
  const lesson = await loadLesson(lessonId);
  if (!lesson) return null;
  const settings = await createAdminClient().from("settings").select("value").eq("key", "first_lesson_free_cancel_h").single();
  return decideCancellation({
    by,
    status: lesson.status,
    price: lesson.price,
    startsAt: new Date(lesson.starts_at),
    now: new Date(),
    windowH: lesson.tutor?.cancellation_window_h ?? 24,
    firstLessonFreeH: Number(settings.data?.value ?? 2),
    isFirstLessonWithTutor: await isFirstLessonWithTutor(lesson),
    isPackageLesson: !!lesson.package_purchase_id,
    payDirect: lesson.booking?.pay_direct ?? false,
  });
}

/** Dokąd zwrot przy odwołaniu przez rodzica: saldo (od razu, domyślnie) albo karta / konto (kilka dni). */
export type RefundTarget = "wallet" | "card";

export async function cancelLesson(user: CurrentUser, lessonId: string, by: CancelledBy, refundTo: RefundTarget = "card"): Promise<Result> {
  const decision = await previewCancellation(lessonId, by);
  if (!decision) return { ok: false, error: "Nie znaleziono lekcji." };
  if (decision.kind === "not_allowed") return { ok: false, error: decision.message };

  const lesson = (await loadLesson(lessonId))!;
  const { error } = await createAdminClient().rpc("cancel_lesson", {
    p_lesson_id: lessonId,
    p_actor_id: user.id,
    p_by: by,
    p_outcome: decision.kind,
  });
  if (error) return { ok: false, error: dbError(error) };

  // lekcja z pakietu wraca do puli (SQL), nie zwracamy pieniędzy
  const toWallet = decision.kind === "refund" && (lesson.payment?.method === "wallet" || (by === "student" && refundTo === "wallet"));
  if (decision.kind === "refund" && lesson.price > 0 && !lesson.package_purchase_id) {
    try {
      if (toWallet) await creditLessonToWallet(lessonId, lesson.price, "student_cancelled");
      else await refundLessonPayment(lessonId, lesson.price, by === "tutor" ? "tutor_cancelled" : "student_cancelled");
    } catch (e) {
      // lekcja już odwołana — zwrot do dokończenia przez admina
      console.error("Zwrot po odwołaniu:", e);
      if (lesson.payment_id) {
        await createAdminClient().from("payments").update({ needs_attention: true }).eq("id", lesson.payment_id);
      }
      return { ok: true, message: "Lekcja odwołana. Zwrot zlecimy ręcznie i damy Ci znać." };
    }
  }
  return {
    ok: true,
    message:
      decision.kind === "refund" && lesson.package_purchase_id
        ? "Lekcja odwołana i wróciła do pakietu."
        : decision.kind === "refund" && toWallet && lesson.price > 0
          ? "Lekcja odwołana. Pieniądze są już na Twoim saldzie i możesz nimi zapłacić za kolejną lekcję."
          : decision.kind === "refund"
            ? "Lekcja odwołana. Zwrot jest w drodze i dotrze na konto w ciągu kilku dni roboczych."
        : decision.kind === "late_cancel"
          ? "Lekcja odwołana. Zgodnie z zasadami korepetytor otrzyma zapłatę."
          : "Lekcja odwołana.",
  };
}

export async function markLessonOutcome(user: CurrentUser, lessonId: string, outcome: "attended" | "student_no_show"): Promise<Result> {
  const { error } = await createAdminClient().rpc("mark_lesson_outcome", {
    p_lesson_id: lessonId,
    p_actor_id: user.id,
    p_outcome: outcome,
  });
  if (error) return { ok: false, error: dbError(error) };
  return { ok: true, message: outcome === "attended" ? "Oznaczono jako odbytą." : "Oznaczono nieobecność ucznia." };
}

export async function openDispute(
  user: CurrentUser,
  lessonId: string,
  reason: "tutor_no_show" | "lesson_quality" | "technical" | "other",
  description: string,
): Promise<Result> {
  const { error } = await createAdminClient().rpc("open_dispute", {
    p_lesson_id: lessonId,
    p_actor_id: user.id,
    p_reason: reason,
    p_description: description,
  });
  if (error) return { ok: false, error: dbError(error) };
  return { ok: true, message: "Zgłoszenie przyjęte. Wypłata dla korepetytora jest wstrzymana do decyzji zespołu." };
}

export async function requestReschedule(user: CurrentUser, lessonId: string, newStart: string, message: string): Promise<Result> {
  const lesson = await loadLesson(lessonId);
  if (!lesson) return { ok: false, error: "Nie znaleziono lekcji." };
  const duration = Math.round((Date.parse(lesson.ends_at) - Date.parse(lesson.starts_at)) / 60_000) as 45 | 60 | 90;
  const [day] = (await getAvailableSlots(lesson.tutor_id, {
    durationMin: duration,
    fromDate: toWarsaw(new Date(newStart)).date,
    days: 1,
  })) ?? [];
  if (!day?.slots.includes(new Date(newStart).toISOString())) return { ok: false, error: "Ten termin nie jest wolny." };

  const { error } = await createAdminClient().rpc("request_reschedule", {
    p_lesson_id: lessonId,
    p_actor_id: user.id,
    p_new_starts_at: newStart,
    p_message: message,
  });
  if (error) return { ok: false, error: dbError(error) };
  return { ok: true, message: "Prośba wysłana. Korepetytor musi zaakceptować nowy termin." };
}

export async function decideReschedule(user: CurrentUser, requestId: string, accept: boolean): Promise<Result> {
  const { error } = await createAdminClient().rpc("decide_reschedule", {
    p_request_id: requestId,
    p_actor_id: user.id,
    p_accept: accept,
  });
  if (error) return { ok: false, error: dbError(error) };
  return { ok: true, message: accept ? "Lekcja przeniesiona." : "Prośba odrzucona." };
}

/**
 * Wypłaty po oknie sporu (SPEC.md "Wypłata po lekcji"): przelew Stripe z source_transaction,
 * więc działa także zanim środki z BLIK/P24 się rozliczą. Idempotentne (klucz per lekcja).
 */
export async function releasePayouts(): Promise<{ paid: number; waiting: number; failed: number }> {
  const db = createAdminClient();
  const { data: due, error } = await db.rpc("payouts_due", { p_limit: 50 });
  if (error) throw new Error(`payouts_due: ${error.message}`);

  let paid = 0;
  let waiting = 0;
  let failed = 0;
  for (const row of due ?? []) {
    if (!row.ready) {
      waiting += 1; // korepetytor bez aktywnych wypłat Stripe — pieniądze czekają na platformie
      continue;
    }
    try {
      let transferId: string | null = null;
      if (row.tutor_net > 0) {
        const transfer = await getStripe().transfers.create(
          {
            amount: row.tutor_net,
            currency: "pln",
            destination: row.stripe_account_id!,
            ...(row.charge_id ? { source_transaction: row.charge_id } : {}),
            transfer_group: `booking_${row.booking_id}`,
            metadata: { lesson_id: row.lesson_id },
          },
          { idempotencyKey: `transfer_${row.lesson_id}` },
        );
        transferId = transfer.id;
      }
      const { error: recordError } = await db.rpc("record_payout", {
        p_lesson_id: row.lesson_id,
        p_stripe_transfer_id: transferId ?? "",
        p_amount: row.tutor_net,
      });
      if (recordError) throw new Error(recordError.message);
      paid += 1;
    } catch (e) {
      failed += 1;
      console.error(`Wypłata za lekcję ${row.lesson_id}:`, e);
    }
  }
  return { paid, waiting, failed };
}

export type DisputeDecision = "refund" | "tutor_no_show" | "partial" | "payout";

/** Decyzja admina w sporze: najpierw operacje Stripe, potem zapis w bazie. */
export async function resolveDispute(
  admin: CurrentUser,
  disputeId: string,
  decision: DisputeDecision,
  refundAmount: number,
  note: string,
): Promise<Result> {
  const db = createAdminClient();
  const { data: dispute } = await db.from("disputes").select("lesson_id, status").eq("id", disputeId).single();
  if (!dispute || dispute.status !== "open") return { ok: false, error: "Spór nie jest otwarty." };
  const lesson = await loadLesson(dispute.lesson_id);
  if (!lesson) return { ok: false, error: "Nie znaleziono lekcji." };
  if (!note.trim()) return { ok: false, error: "Uzasadnienie decyzji jest obowiązkowe." };

  const refund = decision === "refund" || decision === "tutor_no_show" ? lesson.price : decision === "partial" ? refundAmount : 0;
  if (decision === "partial" && (refund <= 0 || refund >= lesson.price)) {
    return { ok: false, error: "Kwota częściowego zwrotu musi być większa od zera i mniejsza od ceny lekcji." };
  }
  const { data: fees } = await db.from("lessons").select("tutor_net").eq("id", lesson.id).single();
  const transferAmount = decision === "payout" ? (fees?.tutor_net ?? 0) : decision === "partial" ? Math.max(0, (fees?.tutor_net ?? 0) - refund) : 0;
  if (transferAmount > 0 && (!lesson.tutor?.stripe_account_id || !lesson.tutor.payouts_enabled || !(lesson.payment?.stripe_charge_id || lesson.payment?.method === "wallet"))) {
    return { ok: false, error: "Korepetytor nie ma jeszcze aktywnych wypłat w Stripe, więc nie można przelać pieniędzy." };
  }

  try {
    if (refund > 0) await refundLessonPayment(lesson.id, refund, "dispute");
    let transferId = "";
    if (transferAmount > 0) {
      const transfer = await getStripe().transfers.create(
        {
          amount: transferAmount,
          currency: "pln",
          destination: lesson.tutor!.stripe_account_id!,
          ...(lesson.payment?.stripe_charge_id ? { source_transaction: lesson.payment.stripe_charge_id } : {}),
          transfer_group: `booking_${lesson.booking_id}`,
          metadata: { lesson_id: lesson.id, dispute_id: disputeId },
        },
        { idempotencyKey: `transfer_${lesson.id}_dispute` },
      );
      transferId = transfer.id;
    }
    const { error } = await db.rpc("resolve_dispute", {
      p_dispute_id: disputeId,
      p_admin_id: admin.id,
      p_decision: decision,
      p_refund_amount: refund,
      p_stripe_transfer_id: transferId,
      p_transfer_amount: transferAmount,
      p_note: note,
    });
    if (error) return { ok: false, error: dbError(error) };
  } catch (e) {
    console.error("Rozstrzygnięcie sporu:", e);
    return { ok: false, error: "Stripe nie wykonał operacji. Spróbuj jeszcze raz, powtórzenie jest bezpieczne." };
  }
  return { ok: true, message: "Decyzja zapisana." };
}
