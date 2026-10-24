import { describe, expect, it } from "vitest";
// test uruchamia Vitest strony (vitest.config.mts), nie aplikacja
import { APP_LINK_PREFIXES as WEB_PREFIXES } from "../../../src/lib/app-links";
import { APP_LINK_PREFIXES, appPathFor } from "./app-links";

const id = "3f2b6a1e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

describe("linki strony otwierane w aplikacji", () => {
  it("profil, rozmowa i lekcja trafiają na odpowiednie ekrany", () => {
    expect(appPathFor("/korepetytor/anna-k")).toBe("/korepetytor/anna-k");
    expect(appPathFor(`/wiadomosci/${id}`)).toBe(`/rozmowa/${id}`);
    expect(appPathFor(`/panel/lekcje/${id}?nowa=1`)).toBe(`/lekcja/${id}`);
    expect(appPathFor(`/tutor/lekcje/${id}`)).toBe(`/lekcja/${id}`);
    expect(appPathFor("/tutor/kalendarz/")).toBe("/grafik");
    expect(appPathFor("/panel")).toBe("/");
  });

  it("obce i niepasujące adresy zostają bez zmian (null)", () => {
    expect(appPathFor("/z/ABC123")).toBeNull();
    expect(appPathFor("/admin/spory")).toBeNull();
    expect(appPathFor("/wiadomosci/nie-uuid")).toBeNull();
  });

  it("lista ścieżek na stronie (/.well-known) jest taka sama jak w aplikacji", () => {
    expect(WEB_PREFIXES).toEqual(APP_LINK_PREFIXES);
  });
});
