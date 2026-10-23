/**
 * Typy odpowiedzi API /api/v1/* — wspólne dla serwera i aplikacji mobilnej (mobile/).
 * Bez importów: aplikacja dołącza ten plik bezpośrednio (import type).
 */

export type ApiRole = "parent" | "adult_student" | "student_minor" | "tutor" | "admin";

export interface ApiUser {
  id: string;
  email: string | null;
  role: ApiRole;
  fullName: string;
}

export interface ApiErrorBody {
  error: string;
  message?: string;
}

export type Range = [number, number]; // minuty od północy, czas polski

export interface DayPlanLesson {
  id: string;
  studentId: string;
  studentName: string;
  level: string | null;
  subject: string;
  status: string;
  statusLabel: string;
  statusTone: "default" | "secondary" | "destructive" | "outline";
  /** opłacona lub odbyta: pełny kolor na osi; czeka na płatność: przerywana ramka */
  solid: boolean;
  startsAt: string;
  endsAt: string;
  start: string; // HH:MM
  end: string;
  startMin: number;
  endMin: number;
  mode: "online" | "at_tutor" | "at_student";
  place: string | null;
  mapsUrl: string | null;
  /** link do lekcji online tylko w oknie dołączenia (10 min przed do końca) */
  meetingUrl: string | null;
  joinOpensLater: boolean;
  prep: { label: string; text: string }[];
}

export interface DayPlan {
  date: string;
  today: string;
  isVacation: boolean;
  available: Range[];
  blocked: Range[];
  busy: Range[];
  lessons: DayPlanLesson[];
  other: { id: string; start: string; studentName: string; statusLabel: string }[];
  firstHour: number;
  lastHour: number;
  nowMinutes: number | null;
  week: { date: string; hasLessons: boolean }[];
}
