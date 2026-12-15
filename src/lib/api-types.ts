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
  /** link do lekcji online tylko w oknie dołączenia (10 min przed startem do 10 min po końcu) */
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
  /** płatność bezpośrednio u korepetytora (bez płatności w aplikacji) */
  payDirect: boolean;
  prep: { label: string; text: string }[];
  note: { topic: string | null; wentWell: string | null; toImprove: string | null; homework: string | null; progress: number | null } | null;
  privateNote: string | null;
  review: { rating: number; text: string | null } | null;
  /** zgłoszony problem: otwarty albo rozpatrzony */
  dispute: { open: boolean } | null;
  /** prośba o nowy termin czekająca na korepetytora */
  pendingReschedule: { id: string; newStartsAt: string; date: string; start: string; message: string | null } | null;
  actions: {
    markOutcome: boolean;
    editNote: boolean;
    cancel: { message: string; severe: boolean; refundChoice: boolean } | null;
    pay: boolean;
    /** saldo pokrywa lekcję do opłacenia */
    payWithWallet: boolean;
    message: boolean;
    review: boolean;
    /** do kiedy można zgłosić problem (ISO) */
    disputeUntil: string | null;
    /** płacący może poprosić o nowy termin */
    reschedule: boolean;
    /** korepetytor odpowiada na prośbę o nowy termin */
    decideReschedule: boolean;
  };
}

export interface LessonListItem {
  id: string;
  date: string;
  start: string;
  end: string;
  subject: string;
  partnerName: string;
  /** profil korepetytora (do "Zarezerwuj ponownie"); null dla korepetytora i gdy profil jest ukryty */
  tutorSlug: string | null;
  /** zdjęcie korepetytora na karcie lekcji (rodzic, uczeń) */
  partnerPhotoUrl: string | null;
  studentName: string;
  status: string;
  statusLabel: string;
  statusTone: Tone;
  mode: LessonMode;
}

/** Stały termin (co tydzień o tej samej porze) — korepetytor proponuje, rodzic potwierdza. */
export interface StandingItem {
  id: string;
  /** kim jest zalogowany w tym stałym terminie */
  role: "tutor" | "payer";
  status: "proposed" | "active";
  /** rodzic potwierdził, ale pierwsza lekcja czeka na płatność */
  awaitingPayment: boolean;
  /** 1 = poniedziałek … 7 = niedziela */
  weekday: number;
  start: string; // HH:MM
  duration: number;
  mode: LessonMode;
  subject: string;
  /** aktualna cena jednej lekcji (grosze) */
  price: number | null;
  tutorName: string;
  tutorSlug: string | null;
  studentName: string;
  address: string | null;
  note: string | null;
  firstDate: string;
  /** true: karta pobierana 72 h przed; false: rodzic płaci sam do 24 h przed; null: jeszcze nie wybrano */
  autoCharge: boolean | null;
  upcoming: { lessonId: string; date: string; start: string; paid: boolean; statusLabel: string; payBy: string | null }[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  createdAt: string;
  read: boolean;
  /** ekran w aplikacji po stuknięciu (lekcja, rozmowa, zarobki...) */
  path: string | null;
  /** ta sama rzecz na stronie www */
  webPath: string | null;
}

export interface NotificationsData {
  items: NotificationItem[];
  unread: number;
}

export interface NotificationSettingsData {
  categories: {
    id: string;
    title: string;
    description: string;
    /** e-maila nie da się wyłączyć (rezerwacje, płatności) */
    lockedEmail: boolean;
    push: boolean;
    email: boolean;
  }[];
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
  /** zablokowałem tę osobę: nikt w tej rozmowie nie może pisać, dopóki nie odblokuję */
  blockedByMe: boolean;
  tutorSlug: string | null;
  messages: ChatMessageItem[];
}

export interface SubjectItem {
  id: number;
  name: string;
  slug: string;
}

/** Przedmioty, które interesują rodzica / ucznia 18+ (GET/PUT /api/v1/me/interests). */
export interface InterestsData {
  /** wszystkie przedmioty od najpopularniejszych */
  subjects: SubjectItem[];
  /** slugi wybranych */
  selected: string[];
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
  /** w ulubionych użytkownika (serduszko) */
  saved: boolean;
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
  /** w ulubionych zalogowanego płacącego */
  saved: boolean;
  trialPricePct: number | null;
  /** dzieci zalogowanego płacącego, które miały już lekcję próbną u tego korepetytora */
  trialUsedBy: string[];
  cancellationWindowH: number;
  offerings: {
    id: string;
    subject: string;
    modes: LessonMode[];
    /** cena lekcji i pakietów 4 / 8 lekcji (z rabatem korepetytora) dla każdej długości */
    prices: { duration: 45 | 60 | 90; price: number; package4: number | null; package8: number | null }[];
  }[];
  /** aktywne, opłacone pakiety płacącego u tego korepetytora (rezerwacja „z pakietu”) */
  packages: { id: string; studentId: string; offeringId: string; duration: number; left: number; total: number; validUntil: string }[];
  /** saldo płacącego (płatność za pojedynczą lekcję z salda) */
  walletBalance: number;
  /** liczba tygodni do wyboru przy rezerwacji co tydzień */
  seriesWeeks: number[];
  /** tryb bez płatności w aplikacji: tylko pojedyncza lekcja, płatność bezpośrednio u korepetytora */
  directPayment: boolean;
  /** od kiedy w serwisie (ISO) */
  memberSince: string | null;
  /** liczba opinii z 1..5 gwiazdkami (indeks 0 = 1★) */
  ratingDistribution: number[];
  /** ostatnie opinie (każda po odbytej lekcji) */
  reviews: { id: string; rating: number; text: string | null; createdAt: string }[];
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
  /** rezerwacja czekająca na płatność (zamknięcie okna płatności: POST /bookings/<id>/abandon) */
  bookingId: string | null;
}

export interface ActionResponse {
  message: string;
}

/** Profil korepetytora do edycji w aplikacji (GET /api/v1/tutor/profile). */
export interface TutorProfileData {
  slug: string;
  status: string;
  vacationMode: boolean;
  photoUrl: string | null;
  bio: string;
  education: string;
  experience: string;
  videoUrl: string;
  city: string | null;
  district: string | null;
  address: string;
  travelRadiusKm: number;
  cancellationWindowH: number;
  trialPricePct: number | null;
  bufferMin: number;
  minNoticeH: number;
  slotStepMin: number;
  /** własny link do lekcji online (Zoom, Meet…); pusty = pokój Jitsi dla każdej lekcji */
  meetingLink: string;
  offerings: {
    id: string;
    subject: string;
    levels: string[];
    modes: LessonMode[];
    price45: number | null;
    price60: number | null;
    price90: number | null;
    package4: number;
    package8: number;
  }[];
  subjects: SubjectItem[];
  levels: { value: string; label: string }[];
  progress: { canPublish: boolean; missing: string[] };
}

/** Grafik korepetytora (GET /api/v1/tutor/schedule). */
export interface ScheduleData {
  rules: { id: string; weekday: number; start: string; end: string }[];
  exceptions: { id: string; date: string; type: "blocked" | "extra"; start: string | null; end: string | null }[];
  calendars: { id: string; label: string; lastSynced: string | null; lastError: string | null; busyCount: number }[];
}

/** Tydzień korepetytora (GET /api/v1/tutor/week/<data>). */
export interface WeekData {
  days: {
    date: string;
    lessons: { id: string; start: string; end: string; studentName: string; subject: string; statusLabel: string; statusTone: Tone; mode: LessonMode }[];
  }[];
}

/** Zarobki korepetytora (GET /api/v1/tutor/earnings). Kwoty w groszach. */
export interface EarningsData {
  monthNet: number;
  waiting: number;
  available: number;
  held: number;
  paidOut: number;
  quarterRevenue: number;
  quarterLimit: number;
  /** okres startowy: do tej daty tylko koszt płatności zamiast prowizji (rate_bps / 100 = %, fixed w groszach) */
  intro: { endsAt: string; rateBps: number; fixedGrosze: number } | null;
  rows: { id: string; date: string; start: string; student: string; subject: string; status: string; tutorNet: number; payoutAt: string | null }[];
}

export interface TutorStudentsData {
  students: {
    id: string;
    firstName: string;
    level: string;
    source: "marketplace" | "own";
    lessons: number;
    lastLesson: string | null;
    nextLesson: string | null;
    packageLeft: number | null;
  }[];
  invites: { id: string; code: string; label: string | null; url: string; createdAt: string; usedAt: string | null }[];
}

export interface TutorStudentDetail {
  id: string;
  firstName: string;
  level: string;
  goals: string | null;
  notes: string | null;
  source: "marketplace" | "own";
  lessons: {
    id: string;
    date: string;
    start: string;
    subject: string;
    statusLabel: string;
    statusTone: Tone;
    note: { topic: string | null; homework: string | null; progress: number | null } | null;
    privateNote: string | null;
  }[];
}

export interface VerificationData {
  status: "none" | "submitted" | "approved" | "needs_changes" | "rejected";
  reviewNote: string | null;
  isVerified: boolean;
}

/** Płatności i saldo płacącego (GET /api/v1/payments). */
export interface PaymentsData {
  balance: number;
  cashoutAvailable: number;
  payments: { id: string; ref: string; date: string; amount: number; refunded: number; status: string; description: string }[];
  entries: { id: number; date: string; amount: number; label: string }[];
}

export interface ChildItem extends StudentItem {
  levelValue: string;
  goals: string | null;
  notes: string | null;
}
