import { z } from "zod";
import { CONTACT_KIND_MESSAGE, findContactInfo } from "@/lib/contact-info";
import { LEVEL_VALUES } from "@/lib/levels";
import { BIO_MIN_LENGTH } from "@/lib/onboarding";

/**
 * Walidacja profilu korepetytora: kreator na stronie (onboarding/tutor) i API aplikacji (/api/v1/tutor/*).
 * Ceny wpisywane w złotych jako tekst ("80", "79,50"), zapisywane w groszach.
 */

export const zlotyToGrosze = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v.replace(",", ".")))
  .pipe(
    z
      .string()
      .regex(/^\d{1,4}(\.\d{1,2})?$/, { error: "Podaj cenę w złotych, np. 80 albo 79,50." })
      .transform((v) => Math.round(Number(v) * 100))
      .refine((g) => g >= 1000 && g <= 100_000, { error: "Cena musi być między 10 a 1000 zł." })
      .nullable(),
  );

/** Najdłuższy dopuszczalny ciąg bez spacji — dłuższy to zwykle przypadkowe znaki albo zaszyfrowany kontakt. */
const MAX_WORD_LENGTH = 50;

export const noContact = (label: string) =>
  z
    .string()
    .trim()
    .max(4000)
    .superRefine((text, ctx) => {
      const kind = findContactInfo(text);
      if (kind) ctx.addIssue({ code: "custom", message: `${label}: ${CONTACT_KIND_MESSAGE[kind]}` });
      if (text.split(/\s+/).some((word) => word.length > MAX_WORD_LENGTH)) {
        ctx.addIssue({ code: "custom", message: `${label}: tekst zawiera bardzo długi ciąg znaków bez spacji.` });
      }
    });

const offeringFields = z.object({
  subjectId: z.coerce.number().int().positive({ error: "Wybierz przedmiot." }),
  levels: z.array(z.enum(LEVEL_VALUES)).min(1, { error: "Zaznacz co najmniej jeden poziom." }),
  modes: z
    .array(z.enum(["online", "at_tutor", "at_student"]))
    .min(1, { error: "Zaznacz co najmniej jedną formę zajęć." }),
  price45: zlotyToGrosze,
  price60: zlotyToGrosze,
  price90: zlotyToGrosze,
  package4: z.coerce.number().int().min(0).max(50),
  package8: z.coerce.number().int().min(0).max(50),
});

const hasPrice = (o: { price45: number | null; price60: number | null; price90: number | null }) => o.price45 ?? o.price60 ?? o.price90;
const NO_PRICE = { error: "Podaj cenę dla co najmniej jednej długości lekcji.", path: ["price60"] };

export const offeringSchema = offeringFields.refine(hasPrice, NO_PRICE);

/** Zmiana przedmiotu w ofercie: wszystko poza samym przedmiotem (ten zostaje). */
export const offeringUpdateSchema = offeringFields.omit({ subjectId: true }).refine(hasPrice, NO_PRICE);

export const locationSchema = z.object({
  address: z.string().trim().max(200),
  travelRadiusKm: z.coerce.number().int().min(0).max(100),
});

export const aboutSchema = z.object({
  bio: noContact("Bio").pipe(
    z.string().min(BIO_MIN_LENGTH, { error: `Bio musi mieć co najmniej ${BIO_MIN_LENGTH} znaków.` }),
  ),
  education: noContact("Wykształcenie").pipe(z.string().max(1000)),
  experience: noContact("Doświadczenie").pipe(z.string().max(2000)),
  videoUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}/.test(v),
      { error: "Wklej link do filmu na YouTube (youtube.com/watch?v=… albo youtu.be/…)." },
    ),
});

export const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Podaj godzinę." });
export const ruleSchema = z
  .object({ weekday: z.coerce.number().int().min(1).max(7), start: timeOfDay, end: timeOfDay })
  .refine((r) => r.end > r.start, { error: "Koniec musi być po początku.", path: ["end"] });

export const calendarSettingsSchema = z.object({
  bufferMin: z.coerce.number().refine((v) => [0, 10, 15, 30].includes(v)),
  minNoticeH: z.coerce.number().int().min(0).max(168),
  slotStepMin: z.coerce.number().refine((v) => [15, 30].includes(v)),
});

export const publishSchema = z.object({
  cancellationWindowH: z.coerce.number().refine((v) => [12, 24, 48].includes(v)),
  trial: z.enum(["none", "0", "50", "100"]),
  terms: z.literal("on", { error: "Zaakceptuj regulamin, żeby opublikować profil." }),
});

// urlop (całe dni), blokada i dodatkowe godziny w grafiku
export const MAX_VACATION_DAYS = 60;
export const isoDate = z.iso.date({ error: "Podaj datę." });

export const exceptionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("urlop"), from: isoDate, to: isoDate }),
  z.object({ kind: z.literal("blokada"), date: isoDate, start: timeOfDay, end: timeOfDay }),
  z.object({ kind: z.literal("dodatkowe"), date: isoDate, start: timeOfDay, end: timeOfDay }),
]);

