/**
 * Podział kwoty lekcji między platformę i korepetytora (SPEC.md "Podział kwoty").
 * Wszystkie kwoty w groszach (integer). Stawki z tabeli settings, klucz "fees".
 */

export type TutorPlan = "free" | "pro";
export type StudentSource = "marketplace" | "own";

export interface FeeRule {
  /** punkty bazowe: 1500 = 15% */
  rate_bps: number;
  fixed_grosze: number;
}

export interface FeeSettings {
  free_marketplace: FeeRule;
  free_own: FeeRule;
  pro_marketplace: FeeRule;
  pro_own: FeeRule;
}

export interface Split {
  platformFee: number;
  tutorNet: number;
}

export function feeRuleFor(plan: TutorPlan, source: StudentSource, fees: FeeSettings): FeeRule {
  if (plan === "pro") return source === "own" ? fees.pro_own : fees.pro_marketplace;
  return source === "own" ? fees.free_own : fees.free_marketplace;
}

export interface IntroOffer {
  /** ile dni od pierwszej publikacji profilu korepetytor płaci tylko koszt płatności */
  days: number;
  /** do tej daty (start platformy) dotyczy to wszystkich; null = brak */
  until: string | null;
}

/** Okres startowy korepetytora (jak public.intro_active w bazie). */
export function introActive(startedAt: string | null, offer: IntroOffer, now = new Date()): boolean {
  if (offer.until && new Date(offer.until) > now) return true;
  return !!startedAt && new Date(startedAt).getTime() + offer.days * 86_400_000 > now.getTime();
}

/** Do kiedy trwa okres startowy (do pokazania korepetytorowi); null = już nie trwa. */
export function introEndsAt(startedAt: string | null, offer: IntroOffer, now = new Date()): Date | null {
  const ends = [offer.until ? new Date(offer.until) : null, startedAt ? new Date(new Date(startedAt).getTime() + offer.days * 86_400_000) : null]
    .filter((d): d is Date => !!d && d > now)
    .sort((a, b) => b.getTime() - a.getTime());
  return ends[0] ?? null;
}

/**
 * Podział ceny. introRule: w okresie startowym zamiast prowizji tylko koszt płatności
 * (settings.stripe_fee_estimate), niezależnie od planu i źródła ucznia.
 */
export function computeSplit(
  priceGrosze: number,
  plan: TutorPlan,
  source: StudentSource,
  fees: FeeSettings,
  introRule?: FeeRule,
): Split {
  if (!Number.isInteger(priceGrosze) || priceGrosze < 0) {
    throw new RangeError(`priceGrosze must be a non-negative integer, got ${priceGrosze}`);
  }
  if (priceGrosze === 0) return { platformFee: 0, tutorNet: 0 };

  const rule = introRule ?? feeRuleFor(plan, source, fees);
  const platformFee = Math.min(
    priceGrosze,
    Math.round((priceGrosze * rule.rate_bps) / 10_000) + rule.fixed_grosze,
  );
  return { platformFee, tutorNet: priceGrosze - platformFee };
}

const plnFormatter = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" });

/** 8000 -> "80,00 zł" */
export function formatPLN(grosze: number): string {
  return plnFormatter.format(grosze / 100);
}
