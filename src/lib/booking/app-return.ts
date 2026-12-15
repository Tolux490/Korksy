/**
 * Powrót z płatności Stripe do aplikacji mobilnej. Adres podaje aplikacja (korksy:// w zbudowanej aplikacji,
 * exp:// w Expo Go); przyjmujemy tylko te schematy, żeby nie dało się przekierować na obcą stronę.
 */
// korki:// to schemat starszych wersji testowych aplikacji (przed zmianą nazwy na Korksy)
const APP_SCHEMES = ["korksy://", "korki://", "exp://", "exps://"];

export function isAppReturnUrl(url: unknown): url is string {
  return typeof url === "string" && url.length <= 300 && APP_SCHEMES.some((s) => url.startsWith(s)) && !/[\s<>"']/.test(url);
}

/** Adres w aplikacji z wynikiem płatności, np. korksy://platnosc?status=confirmed&lesson=<id>. */
export function appReturnTarget(base: string, params: Record<string, string | null | undefined>): string {
  const query = Object.entries(params)
    .filter((e): e is [string, string] => !!e[1])
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  return query ? `${base}${base.includes("?") ? "&" : "?"}${query}` : base;
}
