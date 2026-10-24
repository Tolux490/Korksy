import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { EarningsData } from "@/lib/api-types";
import { lessonStatus } from "@/lib/lesson-status";
import { introEndsAt, type IntroOffer } from "@/lib/money/split";
import { quarterStart, tutorFinanceRows } from "@/lib/tutor-finance";
import { toWarsaw } from "@/lib/warsaw-time";

/** GET /api/v1/tutor/earnings — te same sumy co /tutor/finanse: do wypłaty, czeka na lekcję, wypłacone, limit kwartalny. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["tutor"]);
  if (!("user" in auth)) return auth;
  const now = new Date();
  const [rows, { data: settingRows }, { data: tutor }] = await Promise.all([
    tutorFinanceRows(auth.user.id, undefined, undefined, auth.supabase),
    auth.supabase.from("settings").select("key, value").in("key", ["unregistered_business_quarterly_limit_grosze", "intro_offer", "stripe_fee_estimate"]),
    auth.supabase.from("tutors").select("intro_started_at").eq("id", auth.user.id).maybeSingle(),
  ]);
  const setting = (key: string) => settingRows?.find((s) => s.key === key)?.value;
  const offer = (setting("intro_offer") ?? { days: 0, until: null }) as unknown as IntroOffer;
  const cost = (setting("stripe_fee_estimate") ?? { rate_bps: 150, fixed_grosze: 100 }) as unknown as { rate_bps: number; fixed_grosze: number };
  const introEnd = introEndsAt(tutor?.intro_started_at ?? null, offer, now);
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
    quarterLimit: Number(setting("unregistered_business_quarterly_limit_grosze") ?? 0),
    intro: introEnd ? { endsAt: introEnd.toISOString(), rateBps: cost.rate_bps, fixedGrosze: cost.fixed_grosze } : null,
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
