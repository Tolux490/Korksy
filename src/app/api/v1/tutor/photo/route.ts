import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { publicEnv } from "@/lib/env";

const schema = z.object({ path: z.string().min(3).max(300).nullable() });

/**
 * POST /api/v1/tutor/photo {path} — zapis zdjęcia profilowego wgranego z aplikacji do tutor-photos/<id>/…
 * (polityka bucketu pozwala wgrywać tylko do własnego folderu). path = null usuwa zdjęcie.
 */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (body.path !== null && !body.path.startsWith(`${auth.user.id}/`)) return apiError(400, "invalid_body", "Nieprawidłowy plik zdjęcia.");

  const storage = auth.supabase.storage.from("tutor-photos");
  const photoUrl = body.path ? `${publicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/tutor-photos/${body.path}` : null;
  const { error } = await auth.supabase.from("tutors").update({ photo_url: photoUrl }).eq("id", auth.user.id);
  if (error) return apiError(422, "rejected", "Nie udało się zapisać zdjęcia.");

  // sprzątanie poprzednich zdjęć z folderu
  const { data: files } = await storage.list(auth.user.id);
  const stale = (files ?? []).map((f) => `${auth.user.id}/${f.name}`).filter((path) => path !== body.path);
  if (stale.length) await storage.remove(stale);
  return apiJson({ message: photoUrl ? "Zdjęcie zapisane." : "Zdjęcie usunięte.", photoUrl });
}
