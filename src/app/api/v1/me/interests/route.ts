import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { InterestsData } from "@/lib/api-types";
import { INTEREST_ROLES, interestsSchema, myInterests, saveInterests } from "@/lib/interests";
import { getSubjects } from "@/lib/tutors";

async function data(selected: string[]): Promise<InterestsData> {
  const subjects = await getSubjects();
  return { subjects: subjects.map((s) => ({ id: s.id, name: s.name, slug: s.slug })), selected };
}

/** GET /api/v1/me/interests — przedmioty, które interesują rodzica / ucznia 18+ (i lista wszystkich do wyboru). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, INTEREST_ROLES);
  if (!("user" in auth)) return auth;
  return apiJson(await data(await myInterests(auth.supabase, auth.user.id)));
}

const schema = z.object({ subjects: interestsSchema });

/** PUT /api/v1/me/interests {subjects: slugi} — zmiana wyboru w ustawieniach. */
export async function PUT(request: NextRequest) {
  const auth = await apiAuth(request, INTEREST_ROLES);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await saveInterests(auth.supabase, auth.user.id, body.subjects))) return apiError(422, "rejected", "Nie udało się zapisać przedmiotów.");
  return apiJson({ message: "Zapisano.", ...(await data(await myInterests(auth.supabase, auth.user.id))) });
}
