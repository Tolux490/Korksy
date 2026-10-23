import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { financeCsv, quarterStart } = await import("./tutor-finance");

describe("quarterStart (czas polski)", () => {
  it("IV kwartał zaczyna się 1 października o północy w Warszawie (UTC+2)", () => {
    expect(quarterStart(new Date("2026-11-15T12:00:00Z")).toISOString()).toBe("2026-09-30T22:00:00.000Z");
  });
  it("I kwartał: 1 stycznia, UTC+1", () => {
    expect(quarterStart(new Date("2027-02-01T00:00:00Z")).toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });
  it("sylwester 23:30 czasu polskiego to jeszcze IV kwartał", () => {
    expect(quarterStart(new Date("2026-12-31T22:30:00Z")).toISOString()).toBe("2026-09-30T22:00:00.000Z");
  });
});

describe("financeCsv", () => {
  it("polski Excel: BOM, średniki, przecinek dziesiętny, cudzysłowy przy średniku", () => {
    const csv = financeCsv([
      {
        id: "1",
        startsAt: "2026-10-07T14:00:00Z",
        status: "paid_out",
        completionReason: "attended",
        student: "Ola; 2 LO",
        subject: "Matematyka",
        price: 8000,
        platformFee: 1200,
        tutorNet: 6800,
        payoutAt: "2026-10-09T16:00:00Z",
        payoutAmount: 6800,
      },
    ]);
    expect(csv.startsWith("﻿Data lekcji;")).toBe(true);
    expect(csv).toContain('2026-10-07 16:00;"Ola; 2 LO";Matematyka;paid_out (attended);80,00;12,00;68,00;2026-10-09 18:00;68,00');
  });
});
