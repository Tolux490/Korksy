import { randomInt } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiAuth, apiBody, apiError, apiJson, isResponse } from "@/lib/api";
import type { TutorStudentsData } from "@/lib/api-types";
import { publicEnv } from "@/lib/env";
import { levelLabel } from "@/lib/levels";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // bez 0/O, 1/l/I
const inviteCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const inviteUrl = (code: string) => `${publicEnv().NEXT_PUBLIC_APP_URL}/z/${code}`;

/** GET /api/v1/tutor/students — uczniowie korepetytora (jak /tutor/uczniowie) i zaproszenia dla własnych uczniów. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const now = new Date().toISOString();
  const [{ data: pairs }, { data: lessons }, { data: packages }, { data: invites }] = await Promise.all([
    auth.supabase.from("tutor_students").select("student_id, source, created_at, student:students(first_name, level)").eq("tutor_id", auth.user.id),
    auth.supabase.from("lessons").select("student_id, starts_at, status").eq("tutor_id", auth.user.id).in("status", ["confirmed", "completed", "paid_out", "disputed", "scheduled"]),
    auth.supabase.from("package_purchases").select("student_id, lessons_total, lessons_used").eq("tutor_id", auth.user.id).eq("status", "active"),
    auth.supabase.from("invites").select("id, code, email, created_at, used_at").eq("tutor_id", auth.user.id).order("created_at", { ascending: false }).limit(20),
  ]);

  const students = (pairs ?? []).map((p) => {
    const own = (lessons ?? []).filter((l) => l.student_id === p.student_id).map((l) => l.starts_at).sort();
    const pkg = (packages ?? []).find((x) => x.student_id === p.student_id);
    return {
      id: p.student_id,
      firstName: p.student?.first_name ?? "Uczeń",
      level: p.student?.level ? levelLabel(p.student.level) : "",
      source: p.source,
      lessons: own.filter((s) => s < now).length,
      lastLesson: own.filter((s) => s < now).at(-1) ?? null,
      nextLesson: own.find((s) => s >= now) ?? null,
      packageLeft: pkg ? pkg.lessons_total - pkg.lessons_used : null,
    };
  });
  students.sort((a, b) => (b.nextLesson ?? b.lastLesson ?? "").localeCompare(a.nextLesson ?? a.lastLesson ?? ""));

  return apiJson<TutorStudentsData>({
    students,
    invites: (invites ?? []).map((i) => ({ id: i.id, code: i.code, label: i.email, url: inviteUrl(i.code), createdAt: i.created_at, usedAt: i.used_at })),
  });
}

/** POST /api/v1/tutor/students {label} — nowe jednorazowe zaproszenie (uczeń własny: niższa prowizja). */
export async function POST(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, z.object({ label: z.string().trim().max(120).default("") }));
  if (isResponse(body)) return body;
  const code = inviteCode();
  const { error } = await auth.supabase.from("invites").insert({ tutor_id: auth.user.id, code, email: body.label || null });
  if (error) return apiError(422, "rejected", "Nie udało się utworzyć zaproszenia.");
  return apiJson({ message: "Zaproszenie gotowe. Wyślij link uczniowi albo rodzicowi.", url: inviteUrl(code) });
}

/** DELETE /api/v1/tutor/students {inviteId} — usunięcie nieużytego zaproszenia. */
export async function DELETE(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const body = await apiBody(request, z.object({ inviteId: z.uuid() }));
  if (isResponse(body)) return body;
  await auth.supabase.from("invites").delete().eq("id", body.inviteId).eq("tutor_id", auth.user.id);
  return apiJson({ message: "Zaproszenie usunięte." });
}
