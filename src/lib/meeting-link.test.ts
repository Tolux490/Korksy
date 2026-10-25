import { describe, expect, it } from "vitest";
import { meetingLinkSchema, meetingProvider } from "./meeting-link";

describe("własny link do lekcji online", () => {
  it("rozpoznaje dostawców, także subdomeny Zooma", () => {
    expect(meetingProvider("https://us05web.zoom.us/j/123?pwd=x")).toBe("Zoom");
    expect(meetingProvider("https://meet.google.com/abc-defg-hij")).toBe("Google Meet");
    expect(meetingProvider("https://teams.microsoft.com/l/meetup-join/x")).toBe("Microsoft Teams");
  });

  it("odrzuca http, podróbki domen i obce strony", () => {
    expect(meetingProvider("http://zoom.us/j/1")).toBeNull();
    expect(meetingProvider("https://zoom.us.evil.pl/j/1")).toBeNull();
    expect(meetingProvider("https://evilzoom.us/j/1")).toBeNull();
    expect(meetingProvider("nie link")).toBeNull();
  });

  it("pusty = brak linku; zły adres = komunikat", () => {
    expect(meetingLinkSchema.parse("  ")).toBeNull();
    expect(meetingLinkSchema.parse(" https://zoom.us/j/1 ")).toBe("https://zoom.us/j/1");
    expect(meetingLinkSchema.safeParse("https://example.com").success).toBe(false);
  });
});
