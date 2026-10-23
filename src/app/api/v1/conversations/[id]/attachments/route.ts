import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import { prepareAttachmentUpload } from "@/lib/chat";
import { asCurrentUser } from "@/lib/mobile";
import { allow, TOO_MANY } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  type: z.string().max(120),
});

/**
 * POST /api/v1/conversations/<id>/attachments — krok 1 wysyłki pliku z aplikacji: jednorazowy podpisany
 * link do wgrania do prywatnego bucketu (te same zasady co na stronie: typy, 10 MB, po 1. opłaconej lekcji).
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/v1/conversations/[id]/attachments">) {
  const auth = await apiAuth(request, ["tutor", "parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, schema);
  if (isResponse(body)) return body;
  if (!(await allow("attachment", auth.user.id))) return apiError(429, "rate_limited", TOO_MANY);
  const result = await prepareAttachmentUpload(asCurrentUser(auth.user), z.uuid().parse((await ctx.params).id), body);
  return result.ok ? apiJson(result.value) : apiError(422, "rejected", result.error);
}
