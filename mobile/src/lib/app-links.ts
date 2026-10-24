/**
 * Linki do strony (https://…/korepetytor/anna-k, /wiadomosci/<id>…) otwierają aplikację, jeśli jest zainstalowana
 * (Universal Links na iPhonie, App Links na Androidzie). Tu: adres strony → ekran aplikacji.
 * Czysty moduł (bez React Native): używa go src/app/+native-intent.tsx, test obok (app-links.test.ts, uruchamia go Vitest strony).
 */

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^\/korepetytor\/([a-z0-9-]+)$/, (m) => `/korepetytor/${m[1]}`],
  [new RegExp(`^/wiadomosci/(${UUID})$`), (m) => `/rozmowa/${m[1]}`],
  [/^\/wiadomosci$/, () => '/wiadomosci'],
  [new RegExp(`^/(?:panel|tutor)/lekcje/(${UUID})$`), (m) => `/lekcja/${m[1]}`],
  [/^\/(?:panel|tutor)(?:\/lekcje)?$/, () => '/'],
  [/^\/panel\/ulubieni$/, () => '/ulubieni'],
  [/^\/panel\/dzieci$/, () => '/dzieci'],
  [/^\/panel\/platnosci$/, () => '/platnosci'],
  [/^\/tutor\/kalendarz$/, () => '/grafik'],
  [/^\/tutor\/finanse$/, () => '/zarobki'],
  [/^\/tutor\/uczniowie$/, () => '/uczniowie'],
  [/^\/tutor\/weryfikacja$/, () => '/weryfikacja'],
  [/^\/tutor\/profil$/, () => '/profil'],
  [/^\/szukaj$/, () => '/szukaj'],
  [/^\/konto$/, () => '/konto'],
];

/** Ścieżki stron, które przejmuje aplikacja (do pliku apple-app-site-association / assetlinks na stronie). */
export const APP_LINK_PREFIXES = ['/korepetytor/*', '/wiadomosci', '/wiadomosci/*', '/panel', '/panel/*', '/tutor', '/tutor/*', '/szukaj', '/konto'];

/** Ekran aplikacji dla adresu strony; null = nie nasz adres (zostaw, jak jest). */
export function appPathFor(webPath: string): string | null {
  const path = webPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  for (const [pattern, to] of RULES) {
    const m = path.match(pattern);
    if (m) return to(m);
  }
  return null;
}
