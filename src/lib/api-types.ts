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
  /** konto z Google / Apple bez wybranej roli: aplikacja pokazuje ekran dokończenia rejestracji */
  signupIncomplete: boolean;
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

export type LessonMode = "online" | "at_tutor" | "at_student";
export type Tone = "default" | "secondary" | "destructive" | "outline";

/** Szczegóły lekcji (GET /api/v1/lessons/<id>) — widok korepetytora albo płacącego / ucznia. */
export interface LessonDetail {
  id: string;
  ref: string;
  viewer: "tutor" | "payer" | "student";
  date: string;
  start: string;
  end: string;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  status: string;
  statusLabel: string;
  statusTone: Tone;
  subject: string;
  studentName: string;
  studentLevel: string | null;
  tutorName: string;
  tutorSlug: string | null;
  mode: LessonMode;
  place: string | null;
  mapsUrl: string | null;
  meetingUrl: string | null;
  joinOpensLater: boolean;
  price: number; // grosze
  prep: { label: string; text: string }[];
  note: { topic: string | null; wentWell: string | null; toImprove: string | null; homework: string | null; progress: number | null } | null;
  privateNote: string | null;
  actions: {
    markOutcome: boolean;
    editNote: boolean;
    cancel: { message: string; severe: boolean; refundChoice: boolean } | null;
    pay: boolean;
    message: boolean;
  };
}

export interface LessonListItem {
  id: string;
  date: string;
  start: string;
  end: string;
  subject: string;
  partnerName: string;
  studentName: string;
  status: string;
  statusLabel: string;
  statusTone: Tone;
  mode: LessonMode;
}

export interface ConversationItem {
  id: string;
  partnerName: string;
  lastMessage: string | null;
  lastAt: string | null;
  unread: boolean;
}

export interface ChatMessageItem {
  id: string;
  mine: boolean;
  body: string;
  isMasked: boolean;
  createdAt: string;
  attachments: { name: string; size: number; type: string; url: string }[];
}

export interface ConversationDetail {
  id: string;
  partnerName: string;
  contactUnlocked: boolean;
  tutorSlug: string | null;
  messages: ChatMessageItem[];
}

export interface SubjectItem {
  id: number;
  name: string;
  slug: string;
}

export interface TutorCard {
  slug: string;
  name: string;
  photoUrl: string | null;
  city: string | null;
  district: string | null;
  rating: number | null;
  ratingCount: number;
  priceFrom: number | null; // grosze za 60 min
  subjects: string[];
  modes: LessonMode[];
  verified: boolean;
  nextSlot: string | null; // ISO
}

export interface TutorDetail {
  slug: string;
  name: string;
  photoUrl: string | null;
  bio: string | null;
  education: string | null;
  experience: string | null;
  city: string | null;
  district: string | null;
  rating: number | null;
  ratingCount: number;
  verified: boolean;
  trialPricePct: number | null;
  /** dzieci zalogowanego płacącego, które miały już lekcję próbną u tego korepetytora */
  trialUsedBy: string[];
  cancellationWindowH: number;
  offerings: { id: string; subject: string; modes: LessonMode[]; prices: { duration: 45 | 60 | 90; price: number }[] }[];
  reviews: { rating: number; text: string | null; createdAt: string }[];
}

export interface SlotDay {
  date: string;
  slots: { start: string; time: string }[];
}

export interface StudentItem {
  id: string;
  firstName: string;
  level: string;
}

export interface BookingResponse {
  /** płatność w przeglądarce (Stripe Checkout) */
  checkoutUrl: string | null;
  /** lekcja zapisana bez płatności (bezpłatna próbna, z pakietu, z salda) */
  lessonId: string | null;
}

export interface ActionResponse {
  message: string;
}
