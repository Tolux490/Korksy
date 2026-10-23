import type { NextRequest } from "next/server";
import { apiAuth, apiJson } from "@/lib/api";
import type { PaymentsData } from "@/lib/api-types";
import { ref } from "@/lib/ref";
import { cashoutAvailable, walletBalance } from "@/lib/wallet";

const TYPE: Record<string, string> = { single: "Lekcja", trial: "Pierwsza lekcja", series: "Seria", package: "Pakiet" };
const STATUS: Record<string, string> = { succeeded: "opłacona", refunded: "zwrócona", partially_refunded: "częściowo zwrócona", failed: "nieudana" };
const WALLET_KIND: Record<string, string> = {
  refund_credit: "Zwrot za odwołaną lekcję",
  lesson_payment: "Płatność za lekcję",
  cashout: "Wypłata na kartę",
  adjustment: "Korekta",
};

/** GET /api/v1/payments — historia płatności i saldo (jak /panel/platnosci). RLS: tylko własne. */
export async function GET(request: NextRequest) {
  const auth = await apiAuth(request, ["parent", "adult_student"]);
  if (!("user" in auth)) return auth;
  const [{ data: payments }, balance, available, { data: entries }] = await Promise.all([
    auth.supabase
      .from("payments")
      .select("id, number, amount, status, created_at, booking:bookings(type, tutor:tutors(display_name), offering:tutor_offerings(subject:subjects(name))), refunds(amount)")
      .eq("payer_id", auth.user.id)
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(100),
    walletBalance(auth.user.id),
    cashoutAvailable(auth.user.id),
    auth.supabase.from("wallet_entries").select("id, amount, kind, created_at").eq("payer_id", auth.user.id).order("created_at", { ascending: false }).limit(30),
  ]);

  return apiJson<PaymentsData>({
    balance,
    cashoutAvailable: available,
    payments: (payments ?? []).map((p) => ({
      id: p.id,
      ref: ref("payment", p.number),
      date: p.created_at,
      amount: p.amount,
      refunded: (p.refunds ?? []).reduce((s, r) => s + r.amount, 0),
      status: STATUS[p.status] ?? p.status,
      description: [TYPE[p.booking?.type ?? ""] ?? "Płatność", p.booking?.offering?.subject?.name, p.booking?.tutor?.display_name].filter(Boolean).join(" · "),
    })),
    entries: (entries ?? []).map((e) => ({ id: e.id, date: e.created_at, amount: e.amount, label: WALLET_KIND[e.kind] ?? e.kind })),
  });
}
