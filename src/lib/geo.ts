/**
 * Miasta i dzielnice obsługiwane w prototypie. Współrzędne to przybliżone
 * środki (do filtra "w promieniu X km"); korepetytor wybiera z listy, więc nie
 * potrzebujemy zewnętrznego geokodowania.
 */
import { slugify } from "@/lib/slug";

export interface Place {
  name: string;
  slug: string;
  lat: number;
  lng: number;
}

export interface City extends Place {
  /** Forma do nagłówków: "w Warszawie" */
  locative: string;
  districts: Place[];
}

const place = (name: string, lat: number, lng: number): Place => ({ name, slug: slugify(name), lat, lng });

const WARSAW_DISTRICTS: Place[] = [
  place("Bemowo", 52.2545, 20.911),
  place("Białołęka", 52.3197, 20.9727),
  place("Bielany", 52.2856, 20.942),
  place("Mokotów", 52.1935, 21.0346),
  place("Ochota", 52.2125, 20.9722),
  place("Praga-Południe", 52.2395, 21.0823),
  place("Praga-Północ", 52.2548, 21.035),
  place("Rembertów", 52.2585, 21.165),
  place("Śródmieście", 52.2319, 21.0067),
  place("Targówek", 52.2911, 21.0496),
  place("Ursus", 52.195, 20.884),
  place("Ursynów", 52.1413, 21.0325),
  place("Wawer", 52.197, 21.17),
  place("Wesoła", 52.24, 21.225),
  place("Wilanów", 52.165, 21.088),
  place("Włochy", 52.194, 20.93),
  place("Wola", 52.2361, 20.9606),
  place("Żoliborz", 52.2687, 20.9828),
];

const city = (name: string, locative: string, lat: number, lng: number, districts: Place[] = []): City => ({
  ...place(name, lat, lng),
  locative,
  districts,
});

export const CITIES: City[] = [
  city("Warszawa", "w Warszawie", 52.2297, 21.0122, WARSAW_DISTRICTS),
  city("Kraków", "w Krakowie", 50.0647, 19.945),
  city("Wrocław", "we Wrocławiu", 51.1079, 17.0385),
  city("Łódź", "w Łodzi", 51.7592, 19.456),
  city("Poznań", "w Poznaniu", 52.4064, 16.9252),
  city("Gdańsk", "w Gdańsku", 54.352, 18.6466),
  city("Gdynia", "w Gdyni", 54.5189, 18.5305),
  city("Szczecin", "w Szczecinie", 53.4285, 14.5528),
  city("Bydgoszcz", "w Bydgoszczy", 53.1235, 18.0084),
  city("Lublin", "w Lublinie", 51.2465, 22.5684),
  city("Katowice", "w Katowicach", 50.2649, 19.0238),
  city("Białystok", "w Białymstoku", 53.1325, 23.1688),
];

export function findCity(slug: string | null | undefined): City | undefined {
  return slug ? CITIES.find((c) => c.slug === slug) : undefined;
}

export function findDistrict(city: City | undefined, slug: string | null | undefined): Place | undefined {
  return city && slug ? city.districts.find((d) => d.slug === slug) : undefined;
}

/** Punkt odniesienia dla filtra promienia: dzielnica, a bez niej środek miasta. */
export function referencePoint(citySlug?: string | null, districtSlug?: string | null): Place | undefined {
  const c = findCity(citySlug);
  return findDistrict(c, districtSlug) ?? c;
}
