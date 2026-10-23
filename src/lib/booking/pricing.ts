/**
 * Cena lekcji z oferty korepetytora (SPEC.md "Produkty płatnicze").
 * Liczona zawsze na serwerze z bazy — nigdy z frontendu.
 */

export const DURATIONS = [45, 60, 90] as const;
export type Duration = (typeof DURATIONS)[number];

export interface OfferingPrices {
  price_45: number | null;
  price_60: number | null;
  price_90: number | null;
}

export function offeredDurations(o: OfferingPrices): Duration[] {
  return DURATIONS.filter((d) => o[`price_${d}`] != null);
}

export function basePrice(o: OfferingPrices, duration: Duration): number | null {
  return o[`price_${duration}`];
}

/**
 * Lekcja próbna: procent ceny ustalony przez korepetytora (0–100%).
 * Zwraca null, gdy danej długości nie ma w ofercie albo korepetytor nie oferuje próbnej.
 */
export function lessonPrice(
  o: OfferingPrices,
  duration: Duration,
  type: "single" | "trial",
  trialPricePct: number | null,
): number | null {
  const base = basePrice(o, duration);
  if (base == null) return null;
  if (type === "single") return base;
  if (trialPricePct == null) return null;
  return Math.round((base * trialPricePct) / 100);
}

export interface PackageOffering extends OfferingPrices {
  package4_discount_pct: number;
  package8_discount_pct: number;
}

/** Cena pakietu: N × cena lekcji − rabat korepetytora (ta sama formuła co create_package_hold w bazie). */
export function packagePrice(o: PackageOffering, duration: Duration, lessons: 4 | 8): number | null {
  const base = basePrice(o, duration);
  if (base == null) return null;
  const discount = lessons === 4 ? o.package4_discount_pct : o.package8_discount_pct;
  return Math.round((lessons * base * (100 - discount)) / 100);
}
