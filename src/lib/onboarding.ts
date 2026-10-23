/**
 * Postęp kreatora korepetytora (SPEC.md "Onboarding", 5 kroków).
 * Czysta funkcja — ta sama logika decyduje o pasku postępu i o tym, czy
 * serwer pozwoli opublikować profil.
 */

export const BIO_MIN_LENGTH = 150;

export const STEPS = [
  { n: 1, title: "Dane", description: "Imię, zdjęcie, miasto" },
  { n: 2, title: "Przedmioty i ceny", description: "Czego uczysz i za ile" },
  { n: 3, title: "O mnie", description: "Bio, wykształcenie, wideo" },
  { n: 4, title: "Dostępność", description: "Tygodniowy grafik" },
  { n: 5, title: "Publikacja", description: "Zasady i wypłaty" },
] as const;

export type StepNumber = (typeof STEPS)[number]["n"];

export interface OnboardingInput {
  fullName: string;
  city: string | null;
  bio: string | null;
  address: string | null;
  travelRadiusKm: number | null;
  offerings: { modes: string[] }[];
  availabilityRules: number;
  status: "draft" | "pending" | "active" | "suspended";
}

export interface OnboardingProgress {
  done: Record<StepNumber, boolean>;
  /** Braki blokujące publikację, po polsku — do pokazania w kroku 5. */
  missing: string[];
  canPublish: boolean;
  firstIncomplete: StepNumber;
}

export function computeOnboarding(input: OnboardingInput): OnboardingProgress {
  const missing: string[] = [];

  const hasFullName = input.fullName.trim().split(/\s+/).length >= 2;
  const step1 = hasFullName && !!input.city;
  if (!hasFullName) missing.push("Podaj imię i nazwisko (krok 1).");
  if (!input.city) missing.push("Wybierz miasto (krok 1).");

  const teachesAtTutor = input.offerings.some((o) => o.modes.includes("at_tutor"));
  const teachesAtStudent = input.offerings.some((o) => o.modes.includes("at_student"));
  const step2 =
    input.offerings.length > 0 &&
    (!teachesAtTutor || !!input.address?.trim()) &&
    (!teachesAtStudent || (input.travelRadiusKm ?? 0) > 0);
  if (input.offerings.length === 0) missing.push("Dodaj co najmniej jeden przedmiot z ceną (krok 2).");
  if (teachesAtTutor && !input.address?.trim()) missing.push("Podaj adres lekcji u siebie (krok 2).");
  if (teachesAtStudent && !((input.travelRadiusKm ?? 0) > 0)) missing.push("Podaj promień dojazdu do ucznia (krok 2).");

  const step3 = (input.bio?.trim().length ?? 0) >= BIO_MIN_LENGTH;
  if (!step3) missing.push(`Napisz bio (min. ${BIO_MIN_LENGTH} znaków, krok 3).`);

  const step4 = input.availabilityRules > 0;
  if (!step4) missing.push("Dodaj co najmniej jeden przedział dostępności (krok 4).");

  const step5 = input.status === "active";
  const done = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 } as Record<StepNumber, boolean>;
  const firstIncomplete = (STEPS.find((s) => !done[s.n])?.n ?? 5) as StepNumber;

  return {
    done,
    missing,
    canPublish: step1 && step2 && step3 && step4 && input.status !== "suspended",
    firstIncomplete,
  };
}

/** Grafik: przedziały tego samego dnia nie mogą na siebie nachodzić. "16:00" < "18:30" działa leksykograficznie. */
export function overlapsExisting(
  rules: { weekday: number; start_time: string; end_time: string }[],
  next: { weekday: number; start: string; end: string },
): boolean {
  return rules.some(
    (r) => r.weekday === next.weekday && r.start_time.slice(0, 5) < next.end && next.start < r.end_time.slice(0, 5),
  );
}
