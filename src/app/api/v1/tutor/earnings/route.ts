import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { EarningsData } from "@/lib/api-types";
import { lessonStatus } from "@/lib/lesson-status";
import { quarterStart, tutorFinanceRows } from "@/lib/tutor-finance";
import { toWarsaw } from "@/lib/warsaw-time";

/** GET /api/v1/tutor/earnings — te same sumy co /tutor/finanse: do wypłaty, czeka na lekcję, wypłacone, limit kwartalny. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const now = new Date();
  const [rows, { data: limits }] = await Promise.all([
    tutorFinanceRows(auth.user.id, undefined, undefined, auth.supabase),
    auth.supabase.from("settings").select("key, value").in("key", ["unregistered_business_quarterly_limit_grosze"]),
  ]);
  const sum = (pred: (r: (typeof rows)[number]) => boolean, key: "tutorNet" | "price" = "tutorNet") =>
    rows.filter(pred).reduce((s, r) => s + r[key], 0);
  const month = toWarsaw(now).date.slice(0, 7);
  const qStart = quarterStart(now).toISOString();

  return apiJson<EarningsData>({
    monthNet: sum((r) => ["completed", "paid_out"].includes(r.status) && toWarsaw(new Date(r.startsAt)).date.startsWith(month)),
    waiting: sum((r) => r.status === "confirmed"),
    available: sum((r) => r.status === "completed"),
    held: sum((r) => r.status === "disputed"),
    paidOut: rows.reduce((s, r) => s + (r.payoutAmount ?? 0), 0),
    quarterRevenue: sum((r) => ["completed", "paid_out"].includes(r.status) && r.startsAt >= qStart, "price"),
    quarterLimit: Number(limits?.[0]?.value ?? 0),
    rows: rows.slice(0, 50).map((r) => ({
      id: r.id,
      date: toWarsaw(new Date(r.startsAt)).date,
      start: toWarsaw(new Date(r.startsAt)).time,
      student: r.student,
      subject: r.subject,
      status: lessonStatus(r.status).label,
      tutorNet: r.tutorNet,
      payoutAt: r.payoutAt,
    })),
  });
}
