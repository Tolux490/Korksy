import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { formatPLN } from "@/lib/money/split";
import { PAYER_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { ref } from "@/lib/ref";
import { cashOutWallet } from "./actions";
import { cashoutAvailable, walletBalance } from "@/lib/wallet";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/action-form";

export const metadata: Metadata = { title: "Płatności" };

const PAYMENT_STATUS: Record<string, string> = {
  pending: "w toku",
  succeeded: "opłacona",
  failed: "nieudana",
  refunded: "zwrócona",
  partially_refunded: "częściowo zwrócona",
};

const TYPE: Record<string, string> = { single: "Lekcja", trial: "Lekcja próbna", series: "Seria", package: "Pakiet" };

const WALLET_KIND: Record<string, string> = {
  refund_credit: "Zwrot za odwołaną lekcję",
  lesson_payment: "Płatność za lekcję",
  cashout: "Wypłata na kartę",
  adjustment: "Korekta",
};

/** Historia płatności płacącego + potwierdzenia do wydruku / PDF (SPEC.md "/panel/platnosci"). RLS: tylko własne. */
export default async function PaymentsPage() {
  const user = await requireRole(PAYER_ROLES);
  const supabase = await createClient();
  const { data: payments } = await supabase
    .from("payments")
    .select(
      "id, number, amount, status, method, created_at, booking:bookings(type, tutor:tutors(display_name), offering:tutor_offerings(subject:subjects(name))), refunds(amount)",
    )
    .eq("payer_id", user.id)
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  const [balance, available, { data: entries }] = await Promise.all([
    walletBalance(user.id),
    cashoutAvailable(user.id),
    supabase.from("wallet_entries").select("id, amount, kind, created_at, lesson:lessons(number)").eq("payer_id", user.id).order("created_at", { ascending: false }).limit(20),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/panel" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Moje lekcje
      </Link>
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Płatności</h1>

      {(balance > 0 || (entries ?? []).length > 0) && (
        <section className="flex flex-col gap-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-muted-foreground text-sm">Saldo w aplikacji</p>
              <p className="text-2xl font-semibold tabular-nums">{formatPLN(balance)}</p>
            </div>
            {available > 0 && (
              <ActionForm action={cashOutWallet} confirm={`Wypłacić ${formatPLN(available)} na kartę albo konto?`}>
                <Button type="submit" variant="outline" size="sm">
                  Wypłać {formatPLN(available)} na kartę
                </Button>
              </ActionForm>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            Saldem zapłacisz za pojedynczą lekcję, lekcję próbną albo kolejną lekcję z serii. Zwrot na kartę trwa do kilku dni roboczych.
          </p>
          {(entries ?? []).length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {(entries ?? []).map((e) => (
                <li key={e.id} className="flex flex-wrap justify-between gap-2">
                  <span className="text-muted-foreground">
                    {WALLET_KIND[e.kind] ?? e.kind}
                    {e.lesson?.number ? ` · ${ref("lesson", e.lesson.number)}` : ""} · {formatLessonTime(e.created_at)}
                  </span>
                  <span className={e.amount > 0 ? "font-medium text-emerald-700 tabular-nums dark:text-emerald-400" : "tabular-nums"}>
                    {e.amount > 0 ? "+" : "−"}
                    {formatPLN(Math.abs(e.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <ul className="divide-y rounded-xl border text-sm">
        {(payments ?? []).map((p) => {
          const refunded = (p.refunds ?? []).reduce((s, r) => s + r.amount, 0);
          return (
            <li key={p.id}>
              <Link href={`/panel/platnosci/${p.id}`} className="hover:bg-muted/50 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <span className="text-muted-foreground font-mono text-xs">{ref("payment", p.number)}</span>
                <span className="font-medium tabular-nums">{formatPLN(p.amount)}</span>
                <span className="text-muted-foreground min-w-0 flex-1 truncate">
                  {[TYPE[p.booking?.type ?? ""] ?? "Płatność", p.booking?.offering?.subject?.name, p.booking?.tutor?.display_name].filter(Boolean).join(" · ")} ·{" "}
                  {formatLessonTime(p.created_at)}
                </span>
                {refunded > 0 && <span className="text-xs">zwrot {formatPLN(refunded)}</span>}
                <Badge variant={p.status === "succeeded" ? "default" : "secondary"}>{PAYMENT_STATUS[p.status] ?? p.status}</Badge>
              </Link>
            </li>
          );
        })}
        {(payments ?? []).length === 0 && <li className="text-muted-foreground px-3 py-6 text-center">Brak płatności.</li>}
      </ul>
      <p className="text-muted-foreground text-xs">Kliknij płatność, żeby otworzyć potwierdzenie. Możesz je wydrukować albo zapisać jako PDF.</p>
    </div>
  );
}
