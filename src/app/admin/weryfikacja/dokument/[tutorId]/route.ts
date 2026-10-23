import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/** Podgląd dokumentu weryfikacyjnego: tylko admin, podpisany link na 5 min, każde otwarcie w logu (SPEC.md "RODO"). */
export async function GET(_request: NextRequest, ctx: RouteContext<"/admin/weryfikacja/dokument/[tutorId]">) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin" || user.isSuspended) return new NextResponse("Forbidden", { status: 403 });
  const { tutorId } = await ctx.params;
  if (!z.uuid().safeParse(tutorId).success) return new NextResponse("Not found", { status: 404 });

  const db = createAdminClient();
  const { data: v } = await db.from("verifications").select("document_path").eq("tutor_id", tutorId).maybeSingle();
  if (!v?.document_path) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await db.storage.from("verification-docs").createSignedUrl(v.document_path, 300);
  if (error || !data) return new NextResponse("Not found", { status: 404 });

  await logAdminAction({ actorId: user.id, action: "document_viewed", targetType: "tutor", targetId: tutorId, details: { path: v.document_path } });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
