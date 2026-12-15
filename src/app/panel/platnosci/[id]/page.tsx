import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND_NAME } from "@/lib/brand";
import { requireRole } from "@/lib/auth";
import { formatPLN } from "@/lib/money/split";
import { PAYER_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { PrintButton } from "./print-button";
import { ref } from "@/lib/ref";

export const metadata: Metadata = { title: "Potwierdzenie płatności" };

const STATUS: Record<string, string> = {
  succeeded: "opłacona",
  failed: "nieudana",
  refunded: "zwrócona w całości",
  partially_refunded: "częściowo zwrócona",
  pending: "w toku",
};

/** Potwierdzenie płatności do druku / „Zapisz jako PDF” w przeglądarce. To nie jest faktura (SPEC: faktury później). */
export default async function PaymentReceiptPage({ params }: PageProps<"/panel/platnosci/[id]">) {
  const user = await requireRole(PAYER_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("payments")
    .select(
      "id, number, amount, status, method, created_at, stripe_payment_intent_id, booking:bookings(type, duration_min, tutor:tutors(display_name), offering:tutor_offerings(subject:subjects(name))), refunds(amount, created_at), lessons!lessons_payment_id_fkey(id, number, starts_at, status, price, student:students(first_name))",
    )
    .eq("id", id)
    .eq("payer_id", user.id)
    .maybeSingle();
  if (!p) notFound();

  return (
    <div className="flex max-w-2xl flex-col gap-6 print:max-w-none">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/panel/platnosci" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> Płatności
        </Link>
        <PrintButton />
      </div>

      <article className="flex flex-col gap-5 rounded-xl border p-6 print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-lg font-bold">{BRAND_NAME}</p>
            <h1 className="text-2xl leading-tight">Potwierdzenie płatności</h1>
          </div>
          <p className="text-muted-foreground text-right text-xs">
            Nr {ref("payment", p.number)}
            <br />
            {formatLessonTime(p.created_at)}
          </p>
        </header>

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Płacący</dt>
          <dd>{user.fullName}</dd>
          <dt className="text-muted-foreground">Korepetytor</dt>
          <dd>{p.booking?.tutor?.display_name ?? "brak"}</dd>
          <dt className="text-muted-foreground">Usługa</dt>
          <dd>
            {p.booking?.offering?.subject?.name} · {p.booking?.duration_min} min
          </dd>
          <dt className="text-muted-foreground">Metoda</dt>
          <dd>{p.method === "wallet" ? "saldo w aplikacji" : `${p.method ?? "brak"} (Stripe)`}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{STATUS[p.status] ?? p.status}</dd>
        </dl>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-left text-xs">
              <th className="py-1 font-normal">Lekcja</th>
              <th className="py-1 font-normal">Uczeń</th>
              <th className="py-1 text-right font-normal">Kwota</th>
            </tr>
          </thead>
          <tbody>
            {(p.lessons ?? []).map((l) => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="py-1.5 first-letter:uppercase">
                  {formatLessonTime(l.starts_at)} <span className="text-muted-foreground text-xs">({ref("lesson", l.number)})</span>
                </td>
                <td className="py-1.5">{l.student?.first_name}</td>
                <td className="py-1.5 text-right tabular-nums">{formatPLN(l.price)}</td>
              </tr>
            ))}
            {(p.lessons ?? []).length === 0 && (
              <tr>
                <td colSpan={3} className="text-muted-foreground py-1.5">
                  {p.booking?.type === "package" ? "Pakiet lekcji (terminy rezerwujesz z puli)" : "brak"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="flex flex-col items-end gap-0.5 text-sm">
          <p>
            Zapłacono: <span className="font-semibold tabular-nums">{formatPLN(p.amount)}</span>
          </p>
          {(p.refunds ?? []).map((r, i) => (
            <p key={i} className="text-muted-foreground">
              Zwrot {formatLessonTime(r.created_at)}: −{formatPLN(r.amount)}
            </p>
          ))}
        </div>

        <footer className="text-muted-foreground border-t pt-3 text-xs">
          Płatność obsłużył Stripe (identyfikator {p.stripe_payment_intent_id ?? "brak"}). Dokument potwierdza zapłatę i nie jest fakturą VAT.
        </footer>
      </article>
    </div>
  );
}
