/**
 * Polska odmiana po liczebniku: 1 lekcja, 2–4 lekcje, 5+ lekcji (także 12–14 lekcji, 22 lekcje).
 * plural(3, "lekcja", "lekcje", "lekcji") → "lekcje"
 */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n);
  if (abs === 1) return one;
  const last = abs % 10;
  const lastTwo = abs % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

/** "3 lekcje", "5 lekcji" */
export const lessonsCount = (n: number) => `${n} ${plural(n, "lekcja", "lekcje", "lekcji")}`;
