import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AUDIT_ACTION_LABELS } from "@/lib/admin";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { formatPLN } from "@/lib/money/split";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { runJobsNow } from "./actions";
import { ActionForm } from "./admin-ui";

export const metadata: Metadata = { title: "Admin: przegląd" };

const PERIODS = [
  { days: 7, label: "7 dni" },
  { days: 30, label: "30 dni" },
  { days: 90, label: "90 dni" },
  { days: 365, label: "Rok" },
];

interface Stats {
  gmv: number;
  paid: number;
  payments: number;
  refunds: number;
  platform_fee: number;
  fee_earned: number;
  fee_upcoming: number;
  tutor_net: number;
  stripe_cost_estimate: number;
  stripe_cost_refunded: number;
  platform_revenue: number;
  pro_subscriptions: number;
  pro_mrr: number;
  wallet_balance_total: number;
  wallet_credits: number;
  active_tutors: number;
  tutors_with_lessons: number;
  active_students: number;
  booked: number;
  abandoned: number;
  cancelled: number;
  trial_pairs: number;
  trial_converted: number;
}

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "brak danych");

/** Statystyki (SPEC.md "panel admina" pkt 8) + ręczne uruchamianie zadań + ostatnie działania. */
export default async function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  await requireRole(["admin"]);
  const { okres } = await searchParams;
  const days = PERIODS.find((p) => String(p.days) === okres)?.days ?? 30;
  const now = requestTime();
  const from = new Date(now - days * 86_400_000).toISOString();
  const to = new Date(now + 86_400_000).toISOString();

  const db = createAdminClient();
  const [{ data: raw }, { data: log }, { data: jobs }, { data: http }] = await Promise.all([
    db.rpc("admin_stats", { p_from: from, p_to: to }),
    db
      .from("admin_audit_log")
      .select("id, action, target_type, target_id, comment, created_at, actor:profiles(full_name)")
      .order("created_at", { ascending: false })
      .limit(15),
    db.rpc("app_cron_status"),
    db.rpc("app_cron_http_recent", { p_limit: 20 }),
  ]);
  const s = (raw ?? {}) as unknown as Stats;
  const appJobs = (jobs ?? []).filter((j) => j.jobname.startsWith("korki-app-"));
  const httpErrors = (http ?? []).filter((r) => r.error_msg || (r.status_code ?? 0) >= 400);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Przegląd</h1>
        <nav className="flex gap-1" aria-label="Okres">
          {PERIODS.map((p) => (
            <Link
              key={p.days}
              href={`/admin?okres=${p.days}`}
              className={cn("rounded-md px-2.5 py-1 text-sm", p.days === days ? "bg-muted font-medium" : "text-muted-foreground")}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Pieniądze</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Wpłaty minus zwroty" value={formatPLN(s.gmv ?? 0)} hint={`${s.payments ?? 0} płatności, zwroty ${formatPLN(s.refunds ?? 0)}`} />
          <Stat
            label="Prowizja z tych wpłat"
            value={formatPLN(s.platform_fee ?? 0)}
            hint={`odbyte ${formatPLN(s.fee_earned ?? 0)}, przed nami ${formatPLN(s.fee_upcoming ?? 0)}`}
          />
          <Stat
            label="Koszt Stripe (szacunek)"
            value={formatPLN(s.stripe_cost_estimate ?? 0)}
            hint={`w tym na zwrotach ${formatPLN(s.stripe_cost_refunded ?? 0)}`}
          />
          <Stat
            label="Zostaje dla platformy"
            value={formatPLN(s.platform_revenue ?? 0)}
            hint={
              s.pro_subscriptions
                ? `plus abonamenty Pro: ${formatPLN(s.pro_mrr ?? 0)} / mies. (${s.pro_subscriptions})`
                : "bez płatnych abonamentów Pro"
            }
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Liczymy wpłaty z wybranego okresu: prowizję z ich lekcji (odbytych i zaplanowanych) minus szacowany koszt Stripe (ustawienie{" "}
          <code>stripe_fee_estimate</code>). Przy zwrocie Stripe nie oddaje swojej opłaty, więc zwrot to dla nas koszt. Korepetytorzy
          dostali {formatPLN(s.tutor_net ?? 0)} za lekcje odbyte w okresie. Saldo klientów w aplikacji: {formatPLN(s.wallet_balance_total ?? 0)}
          (w okresie zwroty na saldo: {formatPLN(s.wallet_credits ?? 0)}).
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Ruch</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Aktywni korepetytorzy" value={String(s.active_tutors ?? 0)} hint={`${s.tutors_with_lessons ?? 0} z lekcjami w okresie`} />
          <Stat label="Aktywni uczniowie" value={String(s.active_students ?? 0)} hint="z lekcją w okresie" />
          <Stat
            label="Rezerwacje opłacone"
            value={pct((s.booked ?? 0) - (s.abandoned ?? 0), s.booked ?? 0)}
            hint={`${s.abandoned ?? 0} porzuconych płatności`}
          />
          <Stat label="Odwołania" value={pct(s.cancelled ?? 0, (s.booked ?? 0) - (s.abandoned ?? 0))} hint={`${s.cancelled ?? 0} lekcji`} />
          <Stat
            label="Próbna → stały uczeń"
            value={pct(s.trial_converted ?? 0, s.trial_pairs ?? 0)}
            hint={`${s.trial_converted ?? 0} z ${s.trial_pairs ?? 0} par`}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="text-lg">Zadania w tle</h2>
        <p className="text-muted-foreground text-sm">
          Obciążenia serii, wygasanie pakietów, wypłaty 48 h po lekcji i wysyłka e-maili. Po wdrożeniu uruchamia je pg_cron (README, sekcja „Wdrożenie”), a lokalnie ten przycisk.
        </p>
        <ActionForm action={runJobsNow}>
          <Button type="submit" variant="outline" className="self-start">
            Uruchom zadania teraz
          </Button>
        </ActionForm>
        <ul className="divide-y rounded-lg border text-xs">
          {(jobs ?? []).map((j) => (
            <li key={j.jobname} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1.5">
              <code className="font-medium">{j.jobname}</code>
              <code className="text-muted-foreground">{j.schedule}</code>
              <span className={cn("ml-auto", j.last_status === "failed" && "text-destructive")}>
                {j.last_run ? `${j.last_status} · ${formatLessonTime(j.last_run)}` : "jeszcze nie działało"}
              </span>
            </li>
          ))}
          {(jobs ?? []).length === 0 && <li className="text-muted-foreground px-3 py-2">Brak pg_cron w tej bazie.</li>}
        </ul>
        {appJobs.length === 0 ? (
          <p className="text-muted-foreground text-xs">
            Zadania wymagające Stripe/e-maili (<code>korki-app-*</code>) nie są jeszcze zaplanowane. Po wdrożeniu uruchom{" "}
            <code>scripts/schedule-cron.mts</code>.
          </p>
        ) : (
          httpErrors.length > 0 && (
            <p className="text-destructive text-xs">
              Ostatnie błędy wywołań aplikacji: {httpErrors.length} (np. {httpErrors[0].status_code ?? httpErrors[0].error_msg}). Sprawdź
              CRON_SECRET w Vercelu.
            </p>
          )
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Ostatnie działania adminów</h2>
        {(log ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">Jeszcze nic.</p>
        ) : (
          <ul className="divide-y rounded-xl border text-sm">
            {(log ?? []).map((l) => (
              <li key={l.id} className="flex flex-col gap-0.5 px-3 py-2">
                <span>
                  <span className="font-medium">{AUDIT_ACTION_LABELS[l.action] ?? l.action}</span>
                  {l.target_type === "lesson" && l.target_id && (
                    <>
                      {" · "}
                      <Link href={`/admin/lekcje/${l.target_id}`} className="underline underline-offset-4">
                        lekcja
                      </Link>
                    </>
                  )}
                  {["user", "tutor"].includes(l.target_type) && l.target_id && (
                    <>
                      {" · "}
                      <Link href={`/admin/uzytkownicy/${l.target_id}`} className="underline underline-offset-4">
                        konto
                      </Link>
                    </>
                  )}
                  {l.comment && <span className="text-muted-foreground [overflow-wrap:anywhere]">: {l.comment}</span>}
                </span>
                <span className="text-muted-foreground text-xs">
                  {l.actor?.full_name ?? "system"} · {formatLessonTime(l.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </CardHeader>
    </Card>
  );
}
