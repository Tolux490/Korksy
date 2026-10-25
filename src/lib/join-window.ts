/**
 * Kiedy działa przycisk "Dołącz do lekcji" (pokój Jitsi jest ten sam przez cały czas, więc po przypadkowym
 * wyjściu wystarczy kliknąć jeszcze raz): od 10 min przed startem do 10 min po końcu, bo lekcja może się przedłużyć.
 * Także gdy korepetytor oznaczył już lekcję jako odbytą (w trakcie przedłużenia), ale nie po późnym odwołaniu.
 */
export const JOIN_BEFORE_MS = 10 * 60_000;
export const JOIN_AFTER_MS = 10 * 60_000;

export function canJoinLesson(
  l: { status: string; completion_reason?: string | null; starts_at: string; ends_at: string },
  now: number,
): boolean {
  const live = l.status === "confirmed" || (l.status === "completed" && l.completion_reason === "attended");
  return live && now >= Date.parse(l.starts_at) - JOIN_BEFORE_MS && now <= Date.parse(l.ends_at) + JOIN_AFTER_MS;
}

/** Lekcja online, do której jeszcze za wcześnie, żeby dołączyć. */
export const joinOpensLater = (l: { mode: string; starts_at: string }, now: number) => l.mode === "online" && now < Date.parse(l.starts_at) - JOIN_BEFORE_MS;
