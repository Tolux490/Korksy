import { describe, expect, it } from "vitest";
import { canJoinLesson, joinOpensLater } from "./join-window";

const lesson = { status: "confirmed", completion_reason: null, starts_at: "2026-10-27T15:00:00Z", ends_at: "2026-10-27T16:00:00Z", mode: "online" };
const at = (iso: string) => Date.parse(iso);

describe("okno dołączenia do lekcji online", () => {
  it("od 10 min przed startem do 10 min po końcu", () => {
    expect(canJoinLesson(lesson, at("2026-10-27T14:49:00Z"))).toBe(false);
    expect(canJoinLesson(lesson, at("2026-10-27T14:50:00Z"))).toBe(true);
    expect(canJoinLesson(lesson, at("2026-10-27T16:05:00Z"))).toBe(true);
    expect(canJoinLesson(lesson, at("2026-10-27T16:10:00Z"))).toBe(true);
    expect(canJoinLesson(lesson, at("2026-10-27T16:11:00Z"))).toBe(false);
  });

  it("oznaczona jako odbyta w trakcie przedłużenia: dalej można wrócić; późne odwołanie i odwołana: nie", () => {
    const now = at("2026-10-27T16:05:00Z");
    expect(canJoinLesson({ ...lesson, status: "completed", completion_reason: "attended" }, now)).toBe(true);
    expect(canJoinLesson({ ...lesson, status: "completed", completion_reason: "late_cancel" }, now)).toBe(false);
    expect(canJoinLesson({ ...lesson, status: "cancelled" }, now)).toBe(false);
  });

  it("za wcześnie: tylko lekcje online przed otwarciem", () => {
    expect(joinOpensLater(lesson, at("2026-10-27T14:00:00Z"))).toBe(true);
    expect(joinOpensLater(lesson, at("2026-10-27T14:55:00Z"))).toBe(false);
    expect(joinOpensLater({ ...lesson, mode: "at_tutor" }, at("2026-10-27T14:00:00Z"))).toBe(false);
  });
});
