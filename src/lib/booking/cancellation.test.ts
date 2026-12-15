import { describe, expect, it } from "vitest";
import { type CancellationInput, decideCancellation } from "./cancellation";

const NOW = new Date("2026-10-05T10:00:00Z");
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * 3_600_000);

const base: CancellationInput = {
  by: "student",
  status: "confirmed",
  price: 8000,
  startsAt: hoursFromNow(48),
  now: NOW,
  windowH: 24,
  firstLessonFreeH: 2,
  isFirstLessonWithTutor: false,
};

const kind = (over: Partial<CancellationInput>) => decideCancellation({ ...base, ...over }).kind;

describe("decideCancellation — uczeń", () => {
  it("ponad W h przed: pełny zwrot", () => {
    expect(kind({ startsAt: hoursFromNow(25) })).toBe("refund");
    expect(kind({ startsAt: hoursFromNow(24) })).toBe("refund"); // dokładnie W h = jeszcze w oknie
  });

  it("poniżej W h: lekcja przepada (late_cancel)", () => {
    expect(kind({ startsAt: hoursFromNow(23.9) })).toBe("late_cancel");
    expect(kind({ startsAt: hoursFromNow(1) })).toBe("late_cancel");
  });

  it("okno korepetytora 12 h i 48 h", () => {
    expect(kind({ windowH: 12, startsAt: hoursFromNow(13) })).toBe("refund");
    expect(kind({ windowH: 48, startsAt: hoursFromNow(47) })).toBe("late_cancel");
  });

  it("wyjątek: pierwsza lekcja z nowym korepetytorem bez kosztów do 2 h przed", () => {
    expect(kind({ isFirstLessonWithTutor: true, startsAt: hoursFromNow(3) })).toBe("refund");
    expect(kind({ isFirstLessonWithTutor: true, startsAt: hoursFromNow(2) })).toBe("refund");
    expect(kind({ isFirstLessonWithTutor: true, startsAt: hoursFromNow(1.5) })).toBe("late_cancel");
  });

  it("darmowa lekcja próbna: po prostu odwołana", () => {
    expect(kind({ price: 0, startsAt: hoursFromNow(1) })).toBe("free");
  });

  it("po starcie lekcji nie można odwołać (zostaje zgłoszenie problemu)", () => {
    expect(kind({ startsAt: hoursFromNow(-0.1) })).toBe("not_allowed");
  });

  it("tylko potwierdzone lekcje", () => {
    expect(kind({ status: "completed" })).toBe("not_allowed");
    expect(kind({ status: "cancelled" })).toBe("not_allowed");
  });

  it("komunikat mówi wprost, co się stanie", () => {
    expect(decideCancellation({ ...base }).message).toMatch(/pełny zwrot/);
    expect(decideCancellation({ ...base, startsAt: hoursFromNow(5) }).message).toMatch(/przepada/);
  });
});

describe("decideCancellation — pakiety i serie", () => {
  it("lekcja z pakietu: w terminie wraca do pakietu, późno — odliczona", () => {
    const early = decideCancellation({ ...base, isPackageLesson: true });
    expect(early).toMatchObject({ kind: "refund" });
    expect(early.message).toMatch(/wróci do pakietu/);
    expect(decideCancellation({ ...base, isPackageLesson: true, startsAt: hoursFromNow(5) }).message).toMatch(/odliczona z pakietu/);
  });

  it("nieopłacona lekcja serii: odwołanie bez kosztów, także blisko terminu", () => {
    expect(kind({ status: "scheduled", startsAt: hoursFromNow(30) })).toBe("free");
    expect(kind({ status: "scheduled", by: "tutor" })).toBe("free");
  });
});

describe("decideCancellation — korepetytor", () => {
  it("zawsze pełny zwrot, także tuż przed i po starcie (lekcja się nie odbyła)", () => {
    expect(kind({ by: "tutor", startsAt: hoursFromNow(1) })).toBe("refund");
    expect(kind({ by: "tutor", startsAt: hoursFromNow(-0.5) })).toBe("refund");
  });

  it("darmowa próbna: bez zwrotu, bo nie było płatności", () => {
    expect(kind({ by: "tutor", price: 0 })).toBe("free");
  });
});

describe("decideCancellation — płatność bezpośrednio u korepetytora", () => {
  it("bez zwrotu i bez przepadku: zawsze free, także tuż przed lekcją", () => {
    expect(kind({ payDirect: true, startsAt: hoursFromNow(48) })).toBe("free");
    expect(kind({ payDirect: true, startsAt: hoursFromNow(1) })).toBe("free");
    expect(kind({ payDirect: true, by: "tutor", startsAt: hoursFromNow(1) })).toBe("free");
  });

  it("późne odwołanie: komunikat o rozliczeniu z korepetytorem", () => {
    expect(decideCancellation({ ...base, payDirect: true, startsAt: hoursFromNow(3) }).message).toMatch(/rozliczcie się bezpośrednio/);
  });

  it("po starcie uczeń nie odwoła", () => {
    expect(kind({ payDirect: true, startsAt: hoursFromNow(-0.5) })).toBe("not_allowed");
  });
});
