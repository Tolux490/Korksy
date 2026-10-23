import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { startConversation } from "@/lib/chat";
import { asCurrentUser, listConversations } from "@/lib/mobile";

/** GET /api/v1/conversations — rozmowy z ostatnią wiadomością i znacznikiem nieprzeczytanych. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  return apiJson(await listConversations(auth.supabase, auth.user));
}

const schema = z.object({ tutorSlug: z.string().regex(/^[a-z0-9-]{1,80}$/) });

/** POST /api/v1/conversations {tutorSlug} — rodzic / uczeń 18+ pisze do korepetytora z jego profilu. */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  const { data: tutor } = await auth.supabase.from("public_tutors").select("id").eq("slug", body.tutorSlug).maybeSingle();
  if (!tutor?.id) return apiError(404, "not_found", "Nie znaleziono korepetytora.");
  const result = await startConversation(asCurrentUser(auth.user), tutor.id);
  return result.ok ? apiJson({ conversationId: result.value }) : apiError(422, "rejected", result.error);
}
