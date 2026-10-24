import { describe, expect, it } from "vitest";
import { type EmailContext, renderEmail } from "./templates";

const base: EmailContext = {
  appUrl: "https://korki.test",
  recipientName: "Robert",
  recipientIsTutor: false,
  lessonId: "l1",
  startsAt: "2026-10-07T14:00:00Z",
  subject: "Matematyka",
  tutorName: "Anna K.",
  studentName: "Olek",
};

const TYPES = [
  "booking_confirmed",
  "booking_confirmed_tutor",
  "lesson_reminder",
  "lesson_cancelled",
  "lesson_rescheduled",
  "lesson_late_cancelled",
  "mark_lesson",
  "lesson_note",
  "review_request",
  "payout_sent",
  "new_message",
  "package_ending",
  "series_payment_due",
  "dispute_opened",
  "verification_decision",
];

describe("renderEmail", () => {
  it("każdy typ z kolejki ma szablon z tematem i treścią", () => {
    for (const type of TYPES) {
      const email = renderEmail(type, base);
      expect(email, type).not.toBeNull();
      expect(email!.subject.length, type).toBeGreaterThan(5);
      expect(email!.html, type).toContain("Cześć Robert");
    }
    expect(renderEmail("nieznany", base)).toBeNull();
  });

  it("link prowadzi do właściwego panelu (rodzic vs korepetytor)", () => {
    expect(renderEmail("lesson_reminder", base)!.text).toContain("https://korki.test/panel/lekcje/l1");
    expect(renderEmail("mark_lesson", { ...base, recipientIsTutor: true })!.text).toContain("https://korki.test/tutor/lekcje/l1");
  });

  it("temat mówi, o co chodzi, z czasem polskim", () => {
    const email = renderEmail("booking_confirmed", base)!;
    expect(email.subject).toMatch(/Matematyka · śr\., 7 paź, 16:00 · Anna K\./);
    expect(email.attachIcs).toBe(true);
  });

  it("escapuje HTML w danych", () => {
    const email = renderEmail("booking_confirmed", { ...base, tutorName: "<script>x</script>" })!;
    expect(email.html).not.toContain("<script>x");
  });
});

describe("stały termin", () => {
  it("propozycja: kiedy, kto i link do potwierdzenia", () => {
    const email = renderEmail("standing_proposed", { ...base, standingWhen: "wtorki 17:00", tutorName: "Anna K.", studentName: "Kasia" })!;
    expect(email.subject).toBe("Propozycja stałego terminu: wtorki 17:00");
    expect(email.text).toContain("Anna K. proponuje stały termin dla Kasia: wtorki 17:00");
    expect(email.text).toContain("https://korki.test/stale-terminy");
  });
});
