import { describe, expect, it } from "vitest";
import { aboutSchema, offeringSchema, offeringUpdateSchema, ruleSchema } from "./tutor-forms";

const bio = "Uczę matematyki od dziesięciu lat. Przygotowuję do egzaminu ósmoklasisty i matury, tłumaczę spokojnie i na przykładach. Po każdej lekcji uczeń dostaje krótką notatkę i zadania.";

describe("formularze korepetytora", () => {
  it("bio: zwykły tekst z literą s przechodzi, bardzo długi ciąg bez spacji nie", () => {
    expect(aboutSchema.safeParse({ bio, education: "", experience: "", videoUrl: "" }).success).toBe(true);
    const long = `${bio} ${"x".repeat(60)}`;
    expect(aboutSchema.safeParse({ bio: long, education: "", experience: "", videoUrl: "" }).success).toBe(false);
  });

  it("cena w złotych z przecinkiem → grosze; brak żadnej ceny odrzucony", () => {
    const ok = offeringSchema.safeParse({ subjectId: 1, levels: ["liceum"], modes: ["online"], price45: "", price60: "79,50", price90: "", package4: 5, package8: 10 });
    expect(ok.success && ok.data.price60).toBe(7950);
    expect(offeringSchema.safeParse({ subjectId: 1, levels: ["liceum"], modes: ["online"], price45: "", price60: "", price90: "", package4: 0, package8: 0 }).success).toBe(false);
  });

  it("zmiana przedmiotu: bez subjectId, nadal wymaga choć jednej ceny", () => {
    const ok = offeringUpdateSchema.safeParse({ levels: ["liceum"], modes: ["online"], price45: "", price60: "85", price90: "", package4: 5, package8: 10 });
    expect(ok.success && ok.data.price60).toBe(8500);
    expect(ok.success && "subjectId" in ok.data).toBe(false);
    expect(offeringUpdateSchema.safeParse({ levels: ["liceum"], modes: ["online"], price45: "", price60: "", price90: "", package4: 0, package8: 0 }).success).toBe(false);
  });

  it("przedział godzin: koniec po początku", () => {
    expect(ruleSchema.safeParse({ weekday: 1, start: "16:00", end: "20:00" }).success).toBe(true);
    expect(ruleSchema.safeParse({ weekday: 1, start: "20:00", end: "16:00" }).success).toBe(false);
  });
});
