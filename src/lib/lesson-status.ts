/** Etykiety statusów lekcji na ekranie (SPEC.md "Cykl życia lekcji"). */
export const LESSON_STATUS: Record<string, { label: string; tone: "default" | "secondary" | "destructive" | "outline" }> = {
  held: { label: "czeka na płatność", tone: "secondary" },
  scheduled: { label: "do opłacenia", tone: "secondary" },
  confirmed: { label: "potwierdzona", tone: "default" },
  completed: { label: "odbyta", tone: "outline" },
  paid_out: { label: "odbyta", tone: "outline" },
  disputed: { label: "zgłoszony problem", tone: "destructive" },
  cancelled: { label: "odwołana", tone: "secondary" },
  refunded: { label: "zwrócona", tone: "secondary" },
  expired: { label: "nieopłacona", tone: "secondary" },
};

export function lessonStatus(status: string) {
  return LESSON_STATUS[status] ?? { label: status, tone: "secondary" as const };
}
