import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { TutorCard } from "@/lib/api-types";
import { favoriteTutorCards } from "@/lib/favorites";

/** GET /api/v1/favorites — ulubieni korepetytorzy (karty jak w wyszukiwarce, najnowsze na górze). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  return apiJson<{ tutors: TutorCard[] }>({ tutors: await favoriteTutorCards(auth.supabase, auth.user.id) });
}
