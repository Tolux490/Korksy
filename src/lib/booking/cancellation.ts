/**
 * Zasady odwołań (SPEC.md "Zasady odwołań i przeniesień"). Czysta funkcja —
 * ta sama decyzja steruje komunikatem na ekranie i tym, co robi serwer.
 *
 * | Kto i kiedy                           | Uczeń dostaje          | Status lekcji               |
 * | uczeń > W h przed                     | 100% zwrotu            | cancelled                   |
 * | uczeń < W h przed                     | 0%                     | completed (late_cancel)     |
 * | uczeń, 1. lekcja z korepetytorem ≥ 2h | 100% zwrotu (wyjątek)  | cancelled                   |
 * | korepetytor (kiedykolwiek)            | 100% zwrotu            | cancelled (+1 do licznika)  |
 *
 * Płatność u korepetytora (bez płatności w aplikacji): zawsze cancelled bez zwrotu; o zapłacie za późne
 * odwołanie strony rozmawiają same.
 */

export type CancelledBy = "student" | "tutor";

export type CancellationDecision =
  | { kind: "refund"; message: string } // pełny zwrot, cancelled
  | { kind: "free"; message: string } // lekcja bez opłaty (darmowa próbna), cancelled
  | { kind: "late_cancel"; message: string } // bez zwrotu, completed (late_cancel)
  | { kind: "not_allowed"; message: string };

export interface CancellationInput {
  by: CancelledBy;
  status: string;
  price: number;
  startsAt: Date;
  now: Date;
  /** Okno bezpłatnego odwołania korepetytora (12 / 24 / 48 h). */
  windowH: number;
  /** Wyjątek dla pierwszej lekcji z nowym korepetytorem (settings.first_lesson_free_cancel_h). */
  firstLessonFreeH: number;
  isFirstLessonWithTutor: boolean;
  /** Lekcja z pakietu: zamiast zwrotu pieniędzy wraca do puli pakietu. */
  isPackageLesson?: boolean;
  /** Płatność bezpośrednio u korepetytora: aplikacja nie trzyma pieniędzy, więc nie ma zwrotu ani przepadku. */
  payDirect?: boolean;
}

export function decideCancellation(i: CancellationInput): CancellationDecision {
  // lekcja serii jeszcze nieopłacona — nic nie trzeba zwracać
  if (i.status === "scheduled") {
    return { kind: "free", message: "Ta lekcja z serii nie jest jeszcze opłacona, więc odwołasz ją bez kosztów." };
  }
  if (i.status !== "confirmed") {
    return { kind: "not_allowed", message: "Tej lekcji nie można już odwołać." };
  }
  const refundText = i.isPackageLesson ? "lekcja wróci do pakietu" : "dostaniesz pełny zwrot";
  const hoursBefore = (i.startsAt.getTime() - i.now.getTime()) / 3_600_000;

  if (i.payDirect) {
    if (i.by === "tutor") return { kind: "free", message: "Lekcja zostanie odwołana. Uczeń dostanie powiadomienie." };
    if (hoursBefore <= 0) return { kind: "not_allowed", message: "Lekcja już się zaczęła." };
    return hoursBefore >= i.windowH
      ? { kind: "free", message: "Lekcja zostanie odwołana, a termin wróci do kalendarza korepetytora." }
      : {
          kind: "free",
          message: `Do lekcji zostało mniej niż ${i.windowH} h. Korepetytor może poprosić o zapłatę za późne odwołanie, rozliczcie się bezpośrednio.`,
        };
  }

  if (i.by === "tutor") {
    return i.price === 0
      ? { kind: "free", message: "Lekcja zostanie odwołana. Uczeń dostanie powiadomienie." }
      : {
          kind: "refund",
          message: `${i.isPackageLesson ? "Lekcja wróci do pakietu ucznia" : "Uczeń dostanie pełny zwrot"}. Odwołanie obniża Twoją pozycję w wynikach wyszukiwania.`,
        };
  }

  if (hoursBefore <= 0) {
    return {
      kind: "not_allowed",
      message: "Lekcja już się zaczęła. Jeśli coś poszło nie tak, zgłoś problem po lekcji.",
    };
  }
  if (i.price === 0) {
    return { kind: "free", message: "Lekcja próbna była bezpłatna, więc po prostu ją odwołamy." };
  }
  if (hoursBefore >= i.windowH) {
    return { kind: "refund", message: `Odwołujesz ponad ${i.windowH} h przed lekcją, więc ${refundText}.` };
  }
  if (i.isFirstLessonWithTutor && hoursBefore >= i.firstLessonFreeH) {
    return {
      kind: "refund",
      message: `To Twoja pierwsza lekcja z tym korepetytorem. Możesz ją odwołać bez kosztów do ${i.firstLessonFreeH} h przed startem (${refundText}).`,
    };
  }
  return {
    kind: "late_cancel",
    message: `Do lekcji zostało mniej niż ${i.windowH} h. Zgodnie z zasadami korepetytora lekcja przepada${i.isPackageLesson ? " (zostaje odliczona z pakietu)" : " i nie ma zwrotu"}.`,
  };
}
