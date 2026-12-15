import { Download, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { formatPLN } from "@/lib/money/split";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { quarterStart, tutorFinanceRows } from "@/lib/tutor-finance";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finanse" };

const PAYOUT_LABEL: Record<string, string> = {
  confirmed: "czeka na lekcję",
  completed: "wypłata po 48 h",
  paid_out: "wypłacone",
  disputed: "wstrzymane (zgłoszenie)",
  cancelled: "odwołana",
  refunded: "zwrócona",
};

/** Finanse korepetytora (SPEC.md "Finanse"): historia, saldo, CSV, licznik limitu działalności nierejestrowanej. */
export default async function TutorFinancePage() {
  const user = await requireRole(["tutor"]);
  const supabase = await createClient();
  const now = new Date(requestTime());
  const qStart = quarterStart(now);

  const [rows, { data: limits }] = await Promise.all([
    tutorFinanceRows(user.id),
    supabase.from("settings").select("key, value").in("key", ["unregistered_business_quarterly_limit_grosze", "unregistered_business_warn_pct"]),
  ]);
  const limit = Number(limits?.find((l) => l.key === "unregistered_business_quarterly_limit_grosze")?.value ?? 0);
  const warnPct = Number(limits?.find((l) => l.key === "unregistered_business_warn_pct")?.value ?? 80);

  const sum = (pred: (r: (typeof rows)[number]) => boolean, key: "tutorNet" | "price" = "tutorNet") =>
    rows.filter(pred).reduce((s, r) => s + r[key], 0);
  const waiting = sum((r) => r.status === "confirmed");
  const available = sum((r) => r.status === "completed");
  const held = sum((r) => r.status === "disputed");
  const paidOut = rows.reduce((s, r) => s + (r.payoutAmount ?? 0), 0);
  // przychód w kwartale: ceny lekcji, które się odbyły (także późne odwołania) — ostrożnie, brutto
  const quarterRevenue = sum((r) => ["completed", "paid_out"].includes(r.status) && r.startsAt >= qStart.toISOString(), "price");
  const quarterPct = limit > 0 ? Math.round((quarterRevenue / limit) * 100) : 0;
  const year = now.getUTCFullYear();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Finanse</h1>
        <div className="flex flex-wrap gap-2">
          <a href={`/tutor/finanse/csv?rok=${year}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download aria-hidden /> CSV {year}
          </a>
          <Link href="/tutor/wyplaty" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <ExternalLink aria-hidden /> Konto Stripe
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Czeka na lekcję" value={formatPLN(waiting)} />
        <Tile label="Do wypłaty (po 48 h)" value={formatPLN(available)} />
        <Tile label="Wypłacone" value={formatPLN(paidOut)} />
        <Tile label="Wstrzymane" value={formatPLN(held)} />
      </div>

      {limit > 0 && (
        <section className={cn("flex flex-col gap-2 rounded-xl border p-4", quarterPct >= warnPct && "border-amber-500/60 bg-amber-500/5")}>
          <h2 className="text-lg">Limit działalności nierejestrowanej w tym kwartale</h2>
          <div className="bg-muted h-2 overflow-hidden rounded-full">
            <div
              className={cn("h-full rounded-full", quarterPct >= 100 ? "bg-destructive" : quarterPct >= warnPct ? "bg-amber-500" : "bg-primary")}
              style={{ width: `${Math.min(100, quarterPct)}%` }}
            />
          </div>
          <p className="text-sm">
            {formatPLN(quarterRevenue)} z {formatPLN(limit)} ({quarterPct}%)
          </p>
          <p className="text-muted-foreground text-xs">
            {quarterPct >= 100
              ? "Limit przekroczony. Masz 7 dni na rejestrację firmy w CEIDG. Skonsultuj się z księgowym."
              : quarterPct >= warnPct
                ? `Zbliżasz się do limitu (${warnPct}%+). Rozważ rejestrację działalności.`
                : "Liczymy tylko lekcje opłacone w aplikacji. To podpowiedź, a nie porada podatkowa."}
          </p>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg">Historia</h2>
        <ul className="divide-y rounded-xl border text-sm">
          {rows.slice(0, 100).map((r) => (
            <li key={r.id}>
              <Link href={`/tutor/lekcje/${r.id}`} className="hover:bg-muted/50 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <span className="font-medium first-letter:uppercase">{formatLessonTime(r.startsAt)}</span>
                <span className="text-muted-foreground min-w-0 flex-1 truncate">
                  {r.student} · {r.subject}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatPLN(r.price)} − {formatPLN(r.platformFee)} =
                </span>
                <span className="font-medium tabular-nums">{formatPLN(r.tutorNet)}</span>
                <Badge variant={r.status === "paid_out" ? "default" : "secondary"}>{PAYOUT_LABEL[r.status] ?? r.status}</Badge>
              </Link>
            </li>
          ))}
          {rows.length === 0 && <li className="text-muted-foreground px-3 py-6 text-center">Nie masz jeszcze lekcji.</li>}
        </ul>
        <p className="text-muted-foreground text-xs">
          Koszty płatności w Stripe pokrywamy my. Opłata platformy to wszystko, co potrącamy z lekcji.
        </p>
      </section>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}
