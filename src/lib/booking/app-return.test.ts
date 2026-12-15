import { describe, expect, it } from "vitest";
import { appReturnTarget, isAppReturnUrl } from "./app-return";

describe("powrót z płatności do aplikacji", () => {
  it("tylko adresy aplikacji (korksy://, Expo Go), nigdy strony www", () => {
    expect(isAppReturnUrl("korksy://platnosc")).toBe(true);
    expect(isAppReturnUrl("korki://platnosc")).toBe(true);
    expect(isAppReturnUrl("exp://192.168.1.5:8081/--/platnosc")).toBe(true);
    expect(isAppReturnUrl("https://zla-strona.pl/platnosc")).toBe(false);
    expect(isAppReturnUrl("javascript:alert(1)")).toBe(false);
    expect(isAppReturnUrl("korksy://x\"><script>")).toBe(false);
    expect(isAppReturnUrl(undefined)).toBe(false);
  });

  it("dokleja wynik do adresu", () => {
    expect(appReturnTarget("korksy://platnosc", { status: "confirmed", lesson: "abc", x: null })).toBe("korksy://platnosc?status=confirmed&lesson=abc");
    expect(appReturnTarget("exp://h/--/platnosc?a=1", { status: "cancelled" })).toBe("exp://h/--/platnosc?a=1&status=cancelled");
  });
});
