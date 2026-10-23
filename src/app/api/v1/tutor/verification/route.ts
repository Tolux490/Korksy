import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { VerificationData } from "@/lib/api-types";
import { createAdminClient } from "@/lib/supabase/admin";

/** GET /api/v1/tutor/verification — status weryfikacji (dokument, decyzja zespołu). */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const [{ data: v }, { data: t }] = await Promise.all([
    auth.supabase.from("verifications").select("status, review_note").eq("tutor_id", auth.user.id).maybeSingle(),
    auth.supabase.from("tutors").select("is_verified").eq("id", auth.user.id).single(),
  ]);
  return apiJson<VerificationData>({
    status: (v?.status as VerificationData["status"]) ?? "none",
    reviewNote: v?.review_note ?? null,
    isVerified: !!t?.is_verified,
  });
}

/**
 * POST /api/v1/tutor/verification {path} — po wgraniu dokumentu z aplikacji do prywatnego bucketu
 * verification-docs/<id>/… zgłoszenie do kolejki (funkcja bazy sprawdza, że plik leży w folderze korepetytora).
 */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, z.object({ path: z.string().min(3).max(300) }));
  if (isResponse(body)) return body;
  if (!body.path.startsWith(`${auth.user.id}/`)) return apiError(400, "invalid_body", "Nieprawidłowy plik.");
  const { error } = await createAdminClient().rpc("submit_verification", { p_tutor_id: auth.user.id, p_document_path: body.path });
  if (error) return apiError(422, "rejected", "Nie udało się wysłać dokumentu.");
  return apiJson({ message: "Dokument wysłany. Zwykle sprawdzamy go w 1–2 dni robocze." });
}
