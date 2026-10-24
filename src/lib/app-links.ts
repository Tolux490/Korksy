/**
 * Ścieżki strony, które otwiera aplikacja mobilna (Universal Links / App Links) — do plików w /.well-known.
 * Ta sama lista jest w mobile/src/lib/app-links.ts (folder aplikacji nie trafia na Vercel);
 * test mobile/src/lib/app-links.test.ts pilnuje, żeby obie były zgodne.
 */
export const APP_LINK_PREFIXES = ["/korepetytor/*", "/wiadomosci", "/wiadomosci/*", "/panel", "/panel/*", "/tutor", "/tutor/*", "/szukaj", "/konto"];
