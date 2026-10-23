import { describe, expect, it } from "vitest";
import { computeOnboarding, type OnboardingInput, overlapsExisting } from "./onboarding";

const complete: OnboardingInput = {
  fullName: "Anna Kowalska",
  city: "Warszawa",
  bio: "x".repeat(150),
  address: null,
  travelRadiusKm: null,
  offerings: [{ modes: ["online"] }],
  availabilityRules: 2,
  status: "draft",
};

describe("computeOnboarding", () => {
  it("nowy korepetytor: wszystko do zrobienia, zaczyna od kroku 1", () => {
    const p = computeOnboarding({
      ...complete,
      fullName: "Anna",
      city: null,
      bio: null,
      offerings: [],
      availabilityRules: 0,
    });
    expect(p.done).toEqual({ 1: false, 2: false, 3: false, 4: false, 5: false });
    expect(p.firstIncomplete).toBe(1);
    expect(p.canPublish).toBe(false);
    expect(p.missing).toHaveLength(5);
  });

  it("kompletny szkic można opublikować; krok 5 czeka na publikację", () => {
    const p = computeOnboarding(complete);
    expect(p.canPublish).toBe(true);
    expect(p.missing).toEqual([]);
    expect(p.firstIncomplete).toBe(5);
    expect(computeOnboarding({ ...complete, status: "active" }).done[5]).toBe(true);
  });

  it("bio krótsze niż 150 znaków blokuje krok 3", () => {
    const p = computeOnboarding({ ...complete, bio: "x".repeat(149) });
    expect(p.done[3]).toBe(false);
    expect(p.firstIncomplete).toBe(3);
  });

  it("lekcje u siebie wymagają adresu, u ucznia — promienia dojazdu", () => {
    const atTutor = computeOnboarding({ ...complete, offerings: [{ modes: ["at_tutor"] }] });
    expect(atTutor.done[2]).toBe(false);
    expect(atTutor.missing.join()).toMatch(/adres/);
    const atStudent = computeOnboarding({ ...complete, offerings: [{ modes: ["at_student"] }], travelRadiusKm: 0 });
    expect(atStudent.done[2]).toBe(false);
    expect(computeOnboarding({ ...complete, offerings: [{ modes: ["at_student"] }], travelRadiusKm: 5 }).done[2]).toBe(true);
  });

  it("zawieszony profil nie może się sam opublikować", () => {
    expect(computeOnboarding({ ...complete, status: "suspended" }).canPublish).toBe(false);
  });
});

describe("overlapsExisting", () => {
  const rules = [{ weekday: 2, start_time: "16:00:00", end_time: "18:00:00" }];

  it("wykrywa nachodzące przedziały tego samego dnia", () => {
    expect(overlapsExisting(rules, { weekday: 2, start: "17:00", end: "19:00" })).toBe(true);
    expect(overlapsExisting(rules, { weekday: 2, start: "15:00", end: "16:30" })).toBe(true);
  });

  it("przedziały stykające się albo w inny dzień są w porządku", () => {
    expect(overlapsExisting(rules, { weekday: 2, start: "18:00", end: "20:00" })).toBe(false);
    expect(overlapsExisting(rules, { weekday: 3, start: "16:00", end: "18:00" })).toBe(false);
  });
});
