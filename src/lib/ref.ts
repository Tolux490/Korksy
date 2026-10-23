/**
 * Czytelne numery do obsługi: L-1001 lekcja, P-1001 płatność, S-1001 spór, Z-1001 zwrot, W-1001 wypłata.
 * W bazie kolumna `number` (identity); UUID zostają kluczami.
 */
export const REF_PREFIX = { lesson: "L", payment: "P", dispute: "S", refund: "Z", transfer: "W" } as const;
export type RefKind = keyof typeof REF_PREFIX;

export function ref(kind: RefKind, number: number | null | undefined): string {
  return number == null ? "" : `${REF_PREFIX[kind]}-${number}`;
}

const KIND_BY_PREFIX = Object.fromEntries(Object.entries(REF_PREFIX).map(([k, p]) => [p, k])) as Record<string, RefKind>;

/** "L-1042", "l1042", "#P 1001" → { kind, number }; sama liczba → kind null (szukamy wszędzie). */
export function parseRef(input: string): { kind: RefKind | null; number: number } | null {
  const m = input.trim().match(/^#?\s*([LPSZW])?\s*-?\s*(\d{1,12})$/i);
  if (!m) return null;
  return { kind: m[1] ? KIND_BY_PREFIX[m[1].toUpperCase()] : null, number: Number(m[2]) };
}
