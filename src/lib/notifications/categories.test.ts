import { describe, expect, it } from "vitest";
import { parsePrefs, wants } from "./categories";

describe("ustawienia powiadomień", () => {
  it("domyślnie wszystko włączone", () => {
    expect(wants({}, "new_message", "push")).toBe(true);
    expect(wants({}, "lesson_reminder", "email")).toBe(true);
  });

  it("wyłączony push wiadomości nie wyłącza e-maila ani innych kategorii", () => {
    const prefs = parsePrefs({ messages: { push: false } });
    expect(wants(prefs, "new_message", "push")).toBe(false);
    expect(wants(prefs, "new_message", "email")).toBe(true);
    expect(wants(prefs, "lesson_reminder", "push")).toBe(true);
  });

  it("e-maili o rezerwacjach i płatnościach nie da się wyłączyć, pushe tak", () => {
    const prefs = parsePrefs({ bookings: { push: false, email: false }, payments: { email: false } });
    expect(wants(prefs, "lesson_cancelled", "email")).toBe(true);
    expect(wants(prefs, "lesson_cancelled", "push")).toBe(false);
    expect(wants(prefs, "payout_sent", "email")).toBe(true);
  });

  it("weryfikacja i spory zawsze; śmieci w bazie ignorowane", () => {
    expect(wants(parsePrefs({ messages: { push: false } }), "verification_decision", "push")).toBe(true);
    expect(parsePrefs({ messages: { push: "nie" }, hacker: { push: false } })).toEqual({});
    expect(parsePrefs([1, 2])).toEqual({});
  });
});
