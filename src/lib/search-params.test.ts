import { describe, expect, it } from "vitest";
import { findCity, findDistrict, referencePoint } from "./geo";
import { activeFilterCount, parseSearchParams, searchHref, toSearchArgs } from "./search-params";
import { slugify } from "./slug";

describe("slugify (lustro public.slugify)", () => {
  it("usuwa polskie znaki i łączy myślnikami", () => {
    expect(slugify("Praga-Południe")).toBe("praga-poludnie");
    expect(slugify("Łódź")).toBe("lodz");
    expect(slugify("  Żoliborz  ")).toBe("zoliborz");
    expect(slugify("Anna Ż.")).toBe("anna-z");
  });
});

describe("geo", () => {
  it("znajduje miasto i dzielnicę po slugu", () => {
    const warszawa = findCity("warszawa");
    expect(warszawa?.name).toBe("Warszawa");
    expect(findDistrict(warszawa, "mokotow")?.name).toBe("Mokotów");
    expect(findDistrict(warszawa, "nie-ma")).toBeUndefined();
  });

  it("punkt odniesienia: dzielnica, a bez niej środek miasta", () => {
    expect(referencePoint("warszawa", "wola")?.name).toBe("Wola");
    expect(referencePoint("krakow")?.name).toBe("Kraków");
    expect(referencePoint("atlantyda")).toBeUndefined();
  });
});

describe("parseSearchParams", () => {
  it("parsuje poprawne filtry", () => {
    const f = parseSearchParams({
      przedmiot: "matematyka",
      poziom: "liceum",
      miasto: "warszawa",
      cena_do: "120",
      dni: ["2", "4"],
      pory: "wieczor",
      zweryfikowany: "1",
      sort: "cena",
    });
    expect(f).toMatchObject({
      przedmiot: "matematyka",
      poziom: "liceum",
      miasto: "warszawa",
      cena_do: 120,
      dni: [2, 4],
      pory: ["wieczor"],
      zweryfikowany: "1",
      sort: "cena",
    });
  });

  it("ignoruje błędne wartości zamiast rzucać błąd", () => {
    const f = parseSearchParams({
      poziom: "przedszkole",
      cena_do: "abc",
      dni: ["9", "3", "x"],
      promien: "7",
      przedmiot: "<script>",
      strona: "-1",
    });
    expect(f.poziom).toBeUndefined();
    expect(f.cena_do).toBeUndefined();
    expect(f.dni).toEqual([3]);
    expect(f.promien).toBeUndefined();
    expect(f.przedmiot).toBeUndefined();
    expect(f.strona).toBeUndefined();
  });
});

describe("toSearchArgs", () => {
  it("przelicza cenę na grosze i stronę na offset", () => {
    const args = toSearchArgs(parseSearchParams({ cena_do: "80", strona: "3" }));
    expect(args.p_price_max).toBe(8000);
    expect(args.p_offset).toBe(40);
  });

  it("z promieniem używa punktu zamiast twardego filtra miasta", () => {
    const args = toSearchArgs(parseSearchParams({ miasto: "warszawa", dzielnica: "mokotow", promien: "5" }));
    expect(args.p_city).toBeUndefined();
    expect(args.p_district).toBeUndefined();
    expect(args.p_radius_km).toBe(5);
    expect(args.p_lat).toBeCloseTo(52.19, 1);
  });

  it("sortowanie po odległości bez punktu wraca do trafności", () => {
    expect(toSearchArgs(parseSearchParams({ sort: "odleglosc" })).p_sort).toBe("relevance");
  });
});

describe("activeFilterCount i searchHref", () => {
  it("liczy aktywne filtry bez sortowania i strony", () => {
    const f = parseSearchParams({ przedmiot: "fizyka", dni: ["1", "2"], sort: "cena", strona: "2" });
    expect(activeFilterCount(f)).toBe(2);
  });

  it("buduje adres z filtrami i nadpisaniami", () => {
    const f = parseSearchParams({ przedmiot: "fizyka", dni: ["1", "2"] });
    expect(searchHref(f, { strona: 2 })).toBe("/szukaj?przedmiot=fizyka&dni=1&dni=2&strona=2");
  });

  it("tekst i położenie telefonu: q do wyszukiwania, lat/lng jako punkt do sortowania po odległości", () => {
    const args = toSearchArgs(parseSearchParams({ q: " matura ", lat: "52.23", lng: "21.01", sort: "odleglosc", miasto: "warszawa" }));
    expect(args.p_query).toBe("matura");
    expect([args.p_lat, args.p_lng, args.p_sort]).toEqual([52.23, 21.01, "distance"]);
    expect(args.p_city).toBe("warszawa");
    expect(toSearchArgs(parseSearchParams({ q: "a" })).p_query).toBeUndefined();
  });
});
