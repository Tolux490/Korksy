/**
 * Kategorie powiadomień do ustawień użytkownika (profiles.notification_prefs).
 * Zapis: {"messages": {"push": false, "email": true}, ...}; brak wpisu = włączone.
 * E-maili o pieniądzach i zmianach w lekcjach nie da się wyłączyć (lockedEmail), push tak.
 */

export type NotificationChannel = "push" | "email";
export type NotificationCategory = "messages" | "bookings" | "reminders" | "after_lesson" | "payments";

export interface CategoryInfo {
  id: NotificationCategory;
  title: string;
  description: string;
  /** e-mail zawsze wychodzi (transakcyjny), przełącznik dotyczy tylko powiadomień w telefonie */
  lockedEmail: boolean;
  /** dla kogo pokazujemy kategorię w ustawieniach */
  forTutor: boolean;
  forPayer: boolean;
}

export const CATEGORIES: CategoryInfo[] = [
  { id: "messages", title: "Wiadomości", description: "Nowa wiadomość w czacie", lockedEmail: false, forTutor: true, forPayer: true },
  {
    id: "bookings",
    title: "Rezerwacje i zmiany",
    description: "Nowa lekcja, odwołanie, zmiana terminu",
    lockedEmail: true,
    forTutor: true,
    forPayer: true,
  },
  { id: "reminders", title: "Przypomnienia", description: "Dzień i godzinę przed lekcją", lockedEmail: false, forTutor: true, forPayer: true },
  {
    id: "after_lesson",
    title: "Po lekcji",
    description: "Notatki z lekcji, prośby o opinię i oznaczenie lekcji",
    lockedEmail: false,
    forTutor: true,
    forPayer: true,
  },
  {
    id: "payments",
    title: "Płatności",
    description: "Wypłaty, płatności za serię, kończący się pakiet",
    lockedEmail: true,
    forTutor: true,
    forPayer: true,
  },
];

const TYPE_CATEGORY: Record<string, NotificationCategory> = {
  new_message: "messages",
  booking_confirmed: "bookings",
  booking_confirmed_tutor: "bookings",
  lesson_cancelled: "bookings",
  lesson_rescheduled: "bookings",
  lesson_late_cancelled: "bookings",
  lesson_reminder: "reminders",
  mark_lesson: "after_lesson",
  lesson_note: "after_lesson",
  review_request: "after_lesson",
  payout_sent: "payments",
  series_payment_due: "payments",
  package_ending: "payments",
  standing_proposed: "bookings",
  standing_changed: "bookings",
  standing_ended: "bookings",
  // verification_decision, dispute_opened: zawsze (bez kategorii)
};

export type NotificationPrefs = Partial<Record<NotificationCategory, Partial<Record<NotificationChannel, boolean>>>>;

/** Odczyt z bazy (jsonb): tylko znane kategorie i kanały z wartością true/false. */
export function parsePrefs(raw: unknown): NotificationPrefs {
  const prefs: NotificationPrefs = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return prefs;
  for (const c of CATEGORIES) {
    const entry = (raw as Record<string, unknown>)[c.id];
    if (!entry || typeof entry !== "object") continue;
    for (const channel of ["push", "email"] as const) {
      const value = (entry as Record<string, unknown>)[channel];
      if (typeof value === "boolean") (prefs[c.id] ??= {})[channel] = value;
    }
  }
  return prefs;
}

/** Czy wysłać to powiadomienie tym kanałem. */
export function wants(prefs: NotificationPrefs, type: string, channel: NotificationChannel): boolean {
  const category = TYPE_CATEGORY[type];
  if (!category) return true;
  if (channel === "email" && CATEGORIES.find((c) => c.id === category)?.lockedEmail) return true;
  return prefs[category]?.[channel] ?? true;
}

export function categoryOf(type: string): NotificationCategory | null {
  return TYPE_CATEGORY[type] ?? null;
}
