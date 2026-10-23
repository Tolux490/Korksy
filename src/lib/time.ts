/** Strefa czasowa aplikacji (SPEC.md): w bazie UTC, na ekranie zawsze czas polski. */
export const APP_TIME_ZONE = "Europe/Warsaw";

const dateTime = new Intl.DateTimeFormat("pl-PL", {
  timeZone: APP_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** "wt., 3 lut, 17:00" */
export function formatLessonTime(iso: string | Date): string {
  return dateTime.format(typeof iso === "string" ? new Date(iso) : iso);
}

const dateOnly = new Intl.DateTimeFormat("pl-PL", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short", year: "numeric" });

/** "3 lut 2026" */
export function formatDate(iso: string | Date): string {
  return dateOnly.format(typeof iso === "string" ? new Date(iso) : iso);
}
