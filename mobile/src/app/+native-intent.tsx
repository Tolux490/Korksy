import { appPathFor } from '@/lib/app-links';

const WEB_HOSTS = ['korki-six.vercel.app'];

/**
 * Linki z zewnątrz: strona www (Universal Links / App Links) → ekran aplikacji; powrót z płatności
 * (…/platnosc?status=…) odbiera okno płatności, więc nie zmieniamy ekranu. Reszta bez zmian.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string | null {
  try {
    if (/\/platnosc(\?|$)/.test(path)) return null;
    if (/^https?:\/\//.test(path)) {
      const url = new URL(path);
      if (!WEB_HOSTS.includes(url.hostname)) return path;
      return appPathFor(url.pathname) ?? '/';
    }
    return path;
  } catch {
    return '/';
  }
}
