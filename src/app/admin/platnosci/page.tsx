import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import type { Database } from "@/lib/database.types";
import { formatPLN } from "@/lib/money/split";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { ActionForm } from "../admin-ui";
import { refundPayment, replayStripeEvent, resolvePayment } from "./actions";
import { ref } from "@/lib/ref";

export const metadata: Metadata = { title: "Admin: płatności" };

type PaymentStatus = Database["public"]["Enums"]["payment_status"];
const PAYMENT_STATUSES: PaymentStatus[] = ["pending", "succeeded", "failed", "refunded", "partially_refunded"];
const HANDLED_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.dispute.created",
];

/** Stripe: zdarzenia z ostatnich 3 dni, których nie ma w stripe_events (webhook nie doszedł albo się wysypał). */
async function unprocessedEvents(): Promise<{ list: { id: string; type: string; created: number }[]; error?: string }> {
  try {
    const events = await getStripe().events.list({
      limit: 50,
      types: HANDLED_EVENTS,
      created: { gte: Math.floor(requestTime() / 1000) - 3 * 86_400 },
    });
    const ids = events.data.map((e) => e.id);
    if (!ids.length) return { list: [] };
    const { data: done } = await createAdminClient().from("stripe_events").select("id").in("id", ids);
    const seen = new Set((done ?? []).map((d) => d.id));
    return { list: events.data.filter((e) => !seen.has(e.id)).map((e) => ({ id: e.id, type: e.type, created: e.created })) };
  } catch (e) {
    return { list: [], error: e instanceof Error ? e.message : "Stripe niedostępny" };
  }
}

/** Płatności, zwroty, wypłaty, konta Connect, webhooki (SPEC.md "panel admina" pkt 5). */
export default async function AdminPaymentsPage({ searchParams }: PageProps<"/admin/platnosci">) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const status = PAYMENT_STATUSES.find((s) => s === params.status);
  const db = createAdminClient();

  let paymentsQuery = db
    .from("payments")
    .select("id, number, amount, status, method, created_at, needs_attention, payer:profiles!payments_payer_id_fkey(full_name), lessons!lessons_payment_id_fkey(id, number)")
    .order("created_at", { ascending: false })
    .limit(40);
  if (status) paymentsQuery = paymentsQuery.eq("status", status);

  const [{ data: attention }, { data: payments }, { data: refunds }, { data: transfers }, { data: tutors }, events] = await Promise.all([
    db
      .from("payments")
      .select("id, number, amount, status, method, created_at, stripe_payment_intent_id, payer:profiles!payments_payer_id_fkey(full_name), lessons!lessons_payment_id_fkey(id, number, starts_at, status)")
      .eq("needs_attention", true)
      .order("created_at"),
    paymentsQuery,
    db.from("refunds").select("id, number, amount, reason, created_at, lesson_id").order("created_at", { ascending: false }).limit(20),
    db
      .from("transfers")
      .select("id, number, amount, status, created_at, lesson_id, tutor:tutors(display_name)")
      .order("created_at", { ascending: false })
      .limit(20),
    db
      .from("tutors")
      .select("id, display_name, status, stripe_account_id, payouts_enabled, details_submitted")
      .not("stripe_account_id", "is", null)
      .order("payouts_enabled"),
    unprocessedEvents(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">Płatności</h1>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Wymagają uwagi ({attention?.length ?? 0})</h2>
        <p className="text-muted-foreground text-xs">
          Np. spóźniona płatność za wygasłą blokadę, nieudany automatyczny zwrot, spór bankowy (chargeback).
        </p>
        {(attention ?? []).length === 0 && <p className="text-muted-foreground text-sm">Nic nie czeka.</p>}
        <ul className="flex flex-col gap-3">
          {(attention ?? []).map((p) => (
            <li key={p.id} className="flex flex-col gap-3 rounded-xl border border-amber-500/40 p-4 text-sm lg:flex-row">
              <div className="flex flex-1 flex-col gap-1">
                <p className="font-medium">
                  <span className="font-mono">{ref("payment", p.number)}</span> · {formatPLN(p.amount)} · {p.status} · {p.method ?? "brak"}
                </p>
                <p className="text-muted-foreground">
                  {p.payer?.full_name} · {formatLessonTime(p.created_at)}
                </p>
                <p className="text-muted-foreground font-mono text-xs">{p.stripe_payment_intent_id}</p>
                {p.lessons.map((l) => (
                  <Link key={l.id} href={`/admin/lekcje/${l.id}`} className="underline underline-offset-4">
                    Lekcja {ref("lesson", l.number)} · {formatLessonTime(l.starts_at)} ({l.status})
                  </Link>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:w-[34rem]">
                <ActionForm action={refundPayment} confirm="Zlecić zwrot w Stripe? Tego nie da się cofnąć.">
                  <input type="hidden" name="paymentId" value={p.id} />
                  <Input name="amountZl" inputMode="decimal" placeholder="Kwota zł (puste = całość)" aria-label="Kwota zwrotu" />
                  <Input name="comment" placeholder="Komentarz" aria-label="Komentarz" required minLength={5} />
                  <Button type="submit" variant="destructive" size="sm" className="self-start">
                    Zwróć w Stripe
                  </Button>
                </ActionForm>
                <ActionForm action={resolvePayment}>
                  <input type="hidden" name="paymentId" value={p.id} />
                  <Input name="comment" placeholder="Co zrobiono?" aria-label="Komentarz" required minLength={5} />
                  <Button type="submit" variant="outline" size="sm" className="self-start">
                    Oznacz jako rozwiązane
                  </Button>
                </ActionForm>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-medium">Ostatnie płatności</h2>
          <Form action="/admin/platnosci" className="flex gap-2">
            <NativeSelect name="status" defaultValue={status ?? ""} aria-label="Status" className="w-44">
              <option value="">Wszystkie</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" variant="outline" size="sm">
              Filtruj
            </Button>
          </Form>
        </div>
        <ul className="divide-y rounded-xl border text-sm">
          {(payments ?? []).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="text-muted-foreground w-14 font-mono text-xs">{ref("payment", p.number)}</span>
              <span className="w-24 font-medium tabular-nums">{formatPLN(p.amount)}</span>
              <span className="text-muted-foreground min-w-0 flex-1 truncate">
                {p.payer?.full_name} · {p.method ?? "brak"} · {formatLessonTime(p.created_at)}
                {p.lessons.length > 1 && ` · ${p.lessons.length} lekcji`}
              </span>
              {p.lessons.length === 1 && (
                <Link href={`/admin/lekcje/${p.lessons[0].id}`} className="text-xs underline underline-offset-4">
                  lekcja
                </Link>
              )}
              <Badge variant={p.status === "succeeded" ? "default" : p.status === "failed" ? "destructive" : "secondary"}>{p.status}</Badge>
            </li>
          ))}
          {(payments ?? []).length === 0 && <li className="text-muted-foreground px-3 py-4 text-center">Brak.</li>}
        </ul>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Zwroty</h2>
          <ul className="divide-y rounded-xl border text-sm">
            {(refunds ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="text-muted-foreground font-mono text-xs">{ref("refund", r.number)}</span>
                <span className="font-medium tabular-nums">{formatPLN(r.amount)}</span>
                <span className="text-muted-foreground flex-1">
                  {r.reason ?? "brak"} · {formatLessonTime(r.created_at)}
                </span>
                {r.lesson_id && (
                  <Link href={`/admin/lekcje/${r.lesson_id}`} className="text-xs underline underline-offset-4">
                    lekcja
                  </Link>
                )}
              </li>
            ))}
            {(refunds ?? []).length === 0 && <li className="text-muted-foreground px-3 py-4 text-center">Brak.</li>}
          </ul>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Wypłaty dla korepetytorów</h2>
          <ul className="divide-y rounded-xl border text-sm">
            {(transfers ?? []).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="text-muted-foreground font-mono text-xs">{ref("transfer", t.number)}</span>
                <span className="font-medium tabular-nums">{formatPLN(t.amount)}</span>
                <span className="text-muted-foreground flex-1">
                  {t.tutor?.display_name} · {formatLessonTime(t.created_at)}
                </span>
                <Badge variant={t.status === "paid" ? "default" : "secondary"}>{t.status}</Badge>
              </li>
            ))}
            {(transfers ?? []).length === 0 && <li className="text-muted-foreground px-3 py-4 text-center">Brak.</li>}
          </ul>
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Konta Stripe Connect korepetytorów</h2>
        <ul className="divide-y rounded-xl border text-sm">
          {(tutors ?? []).map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <Link href={`/admin/uzytkownicy/${t.id}`} className="font-medium underline-offset-4 hover:underline">
                {t.display_name}
              </Link>
              <span className="text-muted-foreground font-mono text-xs">{t.stripe_account_id}</span>
              <span className="ml-auto flex gap-1.5">
                <Badge variant={t.details_submitted ? "outline" : "secondary"}>{t.details_submitted ? "dane podane" : "dane niepełne"}</Badge>
                <Badge variant={t.payouts_enabled ? "default" : "destructive"}>{t.payouts_enabled ? "wypłaty aktywne" : "wypłaty wyłączone"}</Badge>
              </span>
            </li>
          ))}
          {(tutors ?? []).length === 0 && <li className="text-muted-foreground px-3 py-4 text-center">Żaden korepetytor nie podłączył Stripe.</li>}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Webhooki Stripe bez śladu w bazie (3 dni)</h2>
        <p className="text-muted-foreground text-xs">
          Zdarzenia, których nie zapisał webhook. Lokalnie (bez <code>stripe listen</code>) to normalne, bo płatności potwierdza powrót z
          Checkout. „Przetwórz” uruchamia ten sam kod co webhook; jest bezpieczne do powtórzenia.
        </p>
        {events.error && <p className="text-destructive text-sm">Stripe: {events.error}</p>}
        <ul className="divide-y rounded-xl border text-sm">
          {events.list.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="font-mono text-xs">{e.type}</span>
              <span className="text-muted-foreground flex-1 text-xs">{formatLessonTime(new Date(e.created * 1000))}</span>
              <ActionForm action={replayStripeEvent} className="flex-row items-center">
                <input type="hidden" name="eventId" value={e.id} />
                <Button type="submit" variant="outline" size="sm">
                  Przetwórz
                </Button>
              </ActionForm>
            </li>
          ))}
          {events.list.length === 0 && !events.error && <li className="text-muted-foreground px-3 py-4 text-center">Wszystko przetworzone.</li>}
        </ul>
      </section>
    </div>
  );
}
