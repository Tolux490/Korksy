import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { StandingItem } from "@/lib/api-types";
import { listStanding, proposeStanding } from "@/lib/standing";

/** GET /api/v1/standing — stałe terminy zalogowanego (korepetytora albo rodzica / ucznia 18+) z najbliższymi lekcjami. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  return apiJson<{ standing: StandingItem[] }>({ standing: await listStanding(auth.supabase, auth.user) });
}

const proposeSchema = z.object({
  studentId: z.uuid(),
  offeringId: z.uuid({ error: "Wybierz przedmiot." }),
  weekday: z.number().int().min(1).max(7),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Podaj godzinę, np. 17:00." }),
  duration: z.union([z.literal(45), z.literal(60), z.literal(90)]),
  mode: z.enum(["online", "at_tutor", "at_student"]),
  address: z.string().trim().max(200).optional(),
  firstDate: z.iso.date({ error: "Wybierz datę pierwszej lekcji." }),
  note: z.string().trim().max(500).optional(),
});

/** POST /api/v1/standing — korepetytor proponuje stały termin swojemu uczniowi (rodzic dostaje powiadomienie). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, proposeSchema);
  if (isResponse(body)) return body;
  const result = await proposeStanding(auth.user.id, body);
  if (!result.ok) return apiError(422, "rejected", result.error);
  return apiJson({ message: "Wysłano propozycję. Rodzic potwierdzi ją w aplikacji albo na stronie.", id: result.value });
}
