/** Daty jako "RRRR-MM-DD" (czas polski), bez zależności od Intl na urządzeniu. */

const WEEKDAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const WEEKDAYS_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];
const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];

const parse = (date: string) => new Date(`${date}T12:00:00Z`);

/** Dzisiejsza data na urządzeniu (aplikacja jest dla Polski). Serwer i tak zwraca "today" w czasie polskim. */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Piątek, 23 października" */
export function longDate(date: string): string {
  const d = parse(date);
  const text = `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function weekdayShort(date: string): string {
  return WEEKDAYS_SHORT[parse(date).getUTCDay()];
}

export const dayOfMonth = (date: string) => Number(date.slice(8));

export const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** 1 lekcja, 2 lekcje, 5 lekcji, 22 lekcje */
export function lessonsCount(n: number): string {
  if (n === 1) return '1 lekcja';
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${few ? 'lekcje' : 'lekcji'}`;
}

/** 12000 → "120 zł", 12050 → "120,50 zł" (kwoty w groszach). */
export function pln(grosze: number): string {
  const zl = grosze / 100;
  const text = Number.isInteger(zl) ? String(zl) : zl.toFixed(2).replace('.', ',');
  return `${text.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} zł`;
}

/** "Pt, 23 października, 16:30" */
export function shortDateTime(date: string, time?: string): string {
  const d = parse(date);
  return `${WEEKDAYS_SHORT[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${time ? `, ${time}` : ''}`;
}

/** Data z ISO w czasie urządzenia (Polska): "RRRR-MM-DD" i "HH:MM". */
export function isoToLocal(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** Godzina wpisana byle jak: "13", "9", "930", "13.30", "13:30" -> "13:00", "09:00", "09:30"... albo null. */
export function parseTime(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})(?:[:.,\s]?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return hhmm(h * 60 + min);
}

/**
 * Data wpisana po polsku albo ISO: "24.10", "24.10.2026", "24/10/26", "2026-10-24" -> "RRRR-MM-DD" albo null.
 * Bez roku: najbliższy taki dzień od dziś (w grudniu "5.01" to styczeń następnego roku).
 */
export function parseDate(input: string, today = localToday()): string | null {
  const s = input.trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const pl = s.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2}|\d{4}))?$/);
  let y: number, m: number, d: number;
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (pl) {
    [d, m] = [Number(pl[1]), Number(pl[2])];
    y = pl[3] ? Number(pl[3].length === 2 ? `20${pl[3]}` : pl[3]) : Number(today.slice(0, 4));
  } else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const out = date.toISOString().slice(0, 10);
  if (!iso && !pl?.[3] && out < today) return parseDate(`${d}.${m}.${y + 1}`, today);
  return out;
}

/** "2026-10-24" -> "24.10.2026" (do pól, w których się wpisuje datę). */
export const plDate = (date: string) => `${date.slice(8)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;

const MONTHS_NOMINATIVE = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];

/** "Październik" (mianownik, na kartach lekcji z datą w ramce). */
export const monthName = (date: string) => MONTHS_NOMINATIVE[Number(date.slice(5, 7)) - 1];

/** Ocena po polsku: 4.85 → "4,9". */
export const ratingText = (rating: number) => rating.toFixed(1).replace('.', ',');

const plural = (n: number, one: string, few: string, many: string) => {
  if (n === 1) return `1 ${one}`;
  const isFew = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${isFew ? few : many}`;
};

/** "dziś", "3 dni temu", "2 tygodnie temu", "5 miesięcy temu", "rok temu" (opinie). */
export function timeAgo(iso: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return 'dziś';
  if (days === 1) return 'wczoraj';
  if (days < 7) return `${plural(days, 'dzień', 'dni', 'dni')} temu`;
  if (days < 30) return Math.floor(days / 7) === 1 ? 'tydzień temu' : `${plural(Math.floor(days / 7), 'tydzień', 'tygodnie', 'tygodni')} temu`;
  if (days < 365) return Math.floor(days / 30) === 1 ? 'miesiąc temu' : `${plural(Math.floor(days / 30), 'miesiąc', 'miesiące', 'miesięcy')} temu`;
  return Math.floor(days / 365) === 1 ? 'rok temu' : `${plural(Math.floor(days / 365), 'rok', 'lata', 'lat')} temu`;
}

/** "października 2026" (np. "Na Korksy od października 2026"). */
export function monthYear(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
