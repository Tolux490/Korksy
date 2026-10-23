import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import { LESSON_VIEWS, type LessonView, listLessons } from "@/lib/mobile";

/** GET /api/v1/lessons?view=upcoming|past|cancelled — lekcje użytkownika (RLS: korepetytor, rodzic, uczeń). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request);
  if (!("user" in auth)) return auth;
  const param = request.nextUrl.searchParams.get("view");
  const view: LessonView = param && param in LESSON_VIEWS ? (param as LessonView) : "upcoming";
  return apiJson(await listLessons(auth.supabase, auth.user, view, Date.now()));
}
