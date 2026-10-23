import { formatPLN } from "@/lib/money/split";

/**
 * Opis lekcji próbnej dla rodzica (trial_price_pct: 0–100% ceny, null = brak).
 * Zawsze z kwotą — sam procent ("100% ceny") był niezrozumiały.
 */
export function trialLabel(pct: number | null, cheapest60: number | null): string | null {
  if (pct == null) return null;
  if (pct === 0) return "Pierwsza lekcja próbna gratis";
  const price = cheapest60 != null ? Math.round((cheapest60 * pct) / 100) : null;
  const from = price != null ? `od ${formatPLN(price)}` : "";
  if (pct === 100) return `Lekcja próbna: ${from} (bez zniżki)`.replace(":  (", ": (");
  if (pct === 50) return `Lekcja próbna za pół ceny: ${from}`;
  return `Lekcja próbna −${100 - pct}%: ${from}`;
}
