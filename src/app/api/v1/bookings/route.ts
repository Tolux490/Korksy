import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { BookingResponse } from "@/lib/api-types";
import { SERIES_WEEKS } from "@/lib/booking/series";
import { startBooking } from "@/lib/booking/start";
import { asCurrentUser } from "@/lib/mobile";
import { allow, TOO_MANY } from "@/lib/rate-limit";

const schema = z.object({
  tutorSlug: z.string().min(1),
  offeringId: z.uuid({ error: "Wybierz przedmiot." }),
  studentId: z.uuid({ error: "Wybierz, dla kogo jest lekcja." }),
  start: z.iso.datetime({ offset: true, error: "Wybierz termin." }),
  duration: z.union([z.literal(45), z.literal(60), z.literal(90)]),
  mode: z.enum(["online", "at_tutor", "at_student"]),
  kind: z.enum(["single", "trial", "series", "package4", "package8", "from_package"]).default("single"),
  weeks: z.number().int().refine((w) => (SERIES_WEEKS as readonly number[]).includes(w)).optional(),
  seriesPayment: z.enum(["upfront", "weekly"]).optional(),
  packageId: z.uuid().optional(),
  address: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(2000).optional(),
  useWallet: z.boolean().optional(),
  /** adres aplikacji, do którego Stripe wraca po płatności (korksy://… / exp://…) */
  appReturnUrl: z.string().max(300).optional(),
});

/**
 * POST /api/v1/bookings — rezerwacja: pojedyncza, pierwsza (próbna), co tydzień, pakiet 4 / 8, z pakietu (ta sama logika co na stronie).
 * Płatna lekcja: adres Stripe Checkout do otwarcia w przeglądarce; bezpłatna / z salda: od razu potwierdzona.
 */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (body.mode === "at_student" && !body.address) return apiError(400, "invalid_body", "Podaj adres lekcji.");
  if (!(await allow("booking", auth.user.id))) return apiError(429, "rate_limited", TOO_MANY);

  const result = await startBooking(asCurrentUser(auth.user), body);
  if (!result.ok) return apiError(422, "rejected", result.error);
  const external = /^https?:\/\//.test(result.redirectTo);
  return apiJson<BookingResponse>({ checkoutUrl: external ? result.redirectTo : null, lessonId: null, bookingId: result.bookingId ?? null });
}
