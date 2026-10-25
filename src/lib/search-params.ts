/**
 * Filtry wyszukiwarki w adresie URL (/szukaj?przedmiot=matematyka&miasto=warszawa…).
 * Polskie nazwy parametrów, bo adresy są widoczne dla użytkowników i Google.
 * Błędne wartości są ignorowane, a nie powodują błędu strony.
 */
import { z } from "zod";
import { referencePoint } from "@/lib/geo";
import { LEVEL_VALUES } from "@/lib/levels";

export const MODES = [
  { value: "online", label: "Online" },
  { value: "at_tutor", label: "U korepetytora" },
  { value: "at_student", label: "U ucznia" },
] as const;
export type LessonMode = (typeof MODES)[number]["value"];

export const WEEKDAYS = [
  { value: 1, short: "pn", label: "Poniedziałek" },
  { value: 2, short: "wt", label: "Wtorek" },
  { value: 3, short: "śr", label: "Środa" },
  { value: 4, short: "cz", label: "Czwartek" },
  { value: 5, short: "pt", label: "Piątek" },
  { value: 6, short: "sb", label: "Sobota" },
  { value: 7, short: "nd", label: "Niedziela" },
] as const;

export const DAY_PARTS = [
  { value: "rano", label: "Rano (6–12)" },
  { value: "popoludnie", label: "Po południu (12–17)" },
  { value: "wieczor", label: "Wieczorem (17–22)" },
] as const;
export type DayPart = (typeof DAY_PARTS)[number]["value"];

export const SORTS = [
  { value: "trafnosc", label: "Trafność", db: "relevance" },
  { value: "cena", label: "Cena: od najniższej", db: "price" },
  { value: "ocena", label: "Ocena", db: "rating" },
  { value: "odleglosc", label: "Odległość", db: "distance" },
] as const;

export const PAGE_SIZE = 20;
export const RADIUS_OPTIONS = [2, 5, 10, 20] as const;

const one = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v === "" ? undefined : v),
    schema.optional().catch(undefined) as z.ZodType<z.output<T> | undefined>,
  );
const many = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]),
    z.array(z.unknown()).transform((items) =>
      items.flatMap((item) => {
        const parsed = schema.safeParse(item);
        return parsed.success ? [parsed.data as z.infer<T>] : [];
      }),
    ),
  );

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/);

const schema = z.object({
  przedmiot: one(slug),
  poziom: one(z.enum(LEVEL_VALUES)),
  forma: one(z.enum(MODES.map((m) => m.value) as [LessonMode, ...LessonMode[]])),
  miasto: one(slug),
  dzielnica: one(slug),
  promien: one(z.coerce.number().int().refine((n) => (RADIUS_OPTIONS as readonly number[]).includes(n))),
  cena_do: one(z.coerce.number().int().min(20).max(500)),
  dni: many(z.coerce.number().int().min(1).max(7)),
  pory: many(z.enum(DAY_PARTS.map((p) => p.value) as [DayPart, ...DayPart[]])),
  // "Kiedy?": konkretny dzień (RRRR-MM-DD) i opcjonalnie godzina startu lekcji; tylko korepetytorzy z wolnym terminem
  data: one(z.iso.date()),
  godzina: one(z.coerce.number().int().min(0).max(23)),
  ocena: one(z.coerce.number().min(1).max(5)),
  zweryfikowany: one(z.literal("1")),
  proba: one(z.literal("1")),
  sort: one(z.enum(SORTS.map((s) => s.value) as [string, ...string[]])),
  strona: one(z.coerce.number().int().min(1).max(500)),
  // szukanie po tekście (imię, przedmiot, opis)
  q: one(z.string().trim().min(2).max(80)),
  // „najbliżej mnie” w aplikacji: położenie telefonu (zaokrąglone), bez zapisu
  lat: one(z.coerce.number().min(-90).max(90)),
  lng: one(z.coerce.number().min(-180).max(180)),
});

export type SearchFilters = z.infer<typeof schema>;

export function parseSearchParams(params: Record<string, string | string[] | undefined>): SearchFilters {
  return schema.parse(params);
}

/** Argumenty funkcji SQL public.search_tutors. Cena w filtrze w złotych, w bazie w groszach. */
export function toSearchArgs(f: SearchFilters) {
  const own = f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : undefined;
  const center = own ?? (f.promien ? referencePoint(f.miasto, f.dzielnica) : undefined);
  const sort = SORTS.find((s) => s.value === f.sort)?.db ?? "relevance";
  const page = f.strona ?? 1;
  return {
    p_subject: f.przedmiot,
    p_level: f.poziom,
    p_mode: f.forma,
    // przy promieniu miasto/dzielnica wyznaczają punkt, a nie twardy filtr
    p_city: center && !own ? undefined : f.miasto,
    p_district: center && !own ? undefined : f.dzielnica,
    p_lat: center?.lat,
    p_lng: center?.lng,
    p_radius_km: center ? f.promien : undefined,
    p_query: f.q,
    p_price_max: f.cena_do ? f.cena_do * 100 : undefined,
    p_weekdays: f.dni.length ? f.dni : undefined,
    p_day_parts: f.pory.length ? f.pory : undefined,
    p_min_rating: f.ocena,
    p_verified: f.zweryfikowany === "1",
    p_trial: f.proba === "1",
    p_sort: sort === "distance" && !center ? "relevance" : sort,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  };
}

/** Liczba aktywnych filtrów (bez sortowania i strony) — do przycisku "Filtry (3)". */
export function activeFilterCount(f: SearchFilters): number {
  const single = [f.q, f.przedmiot, f.poziom, f.forma, f.miasto, f.dzielnica, f.promien, f.cena_do, f.ocena, f.zweryfikowany, f.proba];
  return single.filter((v) => v !== undefined).length + (f.dni.length ? 1 : 0) + (f.pory.length ? 1 : 0) + (f.data ? 1 : 0);
}

/** Adres z filtrami, np. do paginacji. Pomija puste wartości. */
export function searchHref(f: Partial<SearchFilters>, overrides: Partial<SearchFilters> = {}): string {
  const merged = { ...f, ...overrides };
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((v) => qs.append(key, String(v)));
    else qs.set(key, String(value));
  }
  const query = qs.toString();
  return query ? `/szukaj?${query}` : "/szukaj";
}
