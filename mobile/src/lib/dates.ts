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
