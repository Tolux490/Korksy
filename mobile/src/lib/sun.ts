/**
 * Wschód i zachód słońca (algorytm NOAA, dokładność ~1–2 min) dla Warszawy.
 * W całej Polsce różnica to najwyżej ok. pół godziny, więc nie pytamy o lokalizację.
 */
const LAT = 52.23;
const LON = 21.01;
const RAD = Math.PI / 180;

export function sunTimes(day: Date): { sunrise: Date; sunset: Date } {
  const y = day.getFullYear();
  const m = day.getMonth();
  const d = day.getDate();
  const base = Date.UTC(y, m, d);
  const n = Math.round((base - Date.UTC(y, 0, 1)) / 86_400_000);
  const g = ((2 * Math.PI) / 365) * n;
  const eqTime =
    229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const lat = LAT * RAD;
  const cosHa = Math.cos(90.833 * RAD) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl);
  const ha = Math.acos(Math.min(1, Math.max(-1, cosHa))) / RAD;
  const at = (minutesUtc: number) => new Date(base + minutesUtc * 60_000);
  return { sunrise: at(720 - 4 * (LON + ha) - eqTime), sunset: at(720 - 4 * (LON - ha) - eqTime) };
}

/** Po zachodzie i przed wschodem słońca. */
export function isNight(now: Date): boolean {
  const { sunrise, sunset } = sunTimes(now);
  return now < sunrise || now >= sunset;
}

/** Najbliższy wschód albo zachód po `now`. */
export function nextSunChange(now: Date): Date {
  const { sunrise, sunset } = sunTimes(now);
  if (now < sunrise) return sunrise;
  if (now < sunset) return sunset;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return sunTimes(tomorrow).sunrise;
}
