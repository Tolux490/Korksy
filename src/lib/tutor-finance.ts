import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

/** Lekcje, które niosą pieniądze dla korepetytora (bez blokad, wygasłych i czekających na płatność serii). */
const MONEY_STATUSES = ["confirmed", "completed", "paid_out", "disputed", "refunded", "cancelled"] as const;

export interface FinanceRow {
  id: string;
  startsAt: string;
  status: string;
  completionReason: string | null;
  student: string;
  subject: string;
  price: number;
  platformFee: number;
  tutorNet: number;
  payoutAt: string | null;
  payoutAmount: number | null;
}

/** Historia finansowa korepetytora (RLS: tylko własne lekcje), od najnowszych. */
export async function tutorFinanceRows(
  tutorId: string,
  from?: string,
  to?: string,
  client?: SupabaseClient<Database>,
): Promise<FinanceRow[]> {
  // strona: klient z ciasteczek; aplikacja: klient z tokenem (oba z RLS korepetytora)
  const supabase = client ?? (await createClient());
  let query = supabase
    .from("lessons")
    .select(
      "id, starts_at, status, completion_reason, price, platform_fee, tutor_net, student:students(first_name), booking:bookings!lessons_booking_id_fkey(offering:tutor_offerings(subject:subjects(name))), transfer:transfers!transfers_lesson_id_fkey(amount, created_at)",
    )
    .eq("tutor_id", tutorId)
    .in("status", [...MONEY_STATUSES])
    .order("starts_at", { ascending: false })
    .limit(2000);
  if (from) query = query.gte("starts_at", from);
  if (to) query = query.lt("starts_at", to);
  const { data } = await query;

  return (data ?? []).map((l) => {
    const transfer = Array.isArray(l.transfer) ? l.transfer[0] : l.transfer;
    // odwołana/zwrócona lekcja nie daje korepetytorowi pieniędzy (poza późnym odwołaniem = completed)
    const earns = !["cancelled", "refunded"].includes(l.status);
    return {
      id: l.id,
      startsAt: l.starts_at,
      status: l.status,
      completionReason: l.completion_reason,
      student: l.student?.first_name ?? "",
      subject: l.booking?.offering?.subject?.name ?? "",
      price: earns ? l.price : 0,
      platformFee: earns ? (l.platform_fee ?? 0) : 0,
      tutorNet: earns ? (l.tutor_net ?? 0) : 0,
      payoutAt: transfer?.created_at ?? null,
      payoutAmount: transfer?.amount ?? null,
    };
  });
}

/** Początek bieżącego kwartału w czasie polskim (limit działalności nierejestrowanej liczy się kwartalnie). */
export function quarterStart(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")!.value);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  const qMonth = Math.floor((month - 1) / 3) * 3 + 1;
  // północ 1. dnia kwartału w Warszawie: UTC+1 (zima) — kwartały zaczynają się w styczniu, kwietniu (UTC+2), lipcu (UTC+2), październiku (UTC+2)
  const offsetH = qMonth === 1 ? 1 : 2;
  return new Date(Date.UTC(year, qMonth - 1, 1, -offsetH));
}

/** CSV dla księgowości: średnik i przecinek dziesiętny (polski Excel), BOM dla UTF-8. */
export function financeCsv(rows: FinanceRow[]): string {
  const zl = (grosze: number) => (grosze / 100).toFixed(2).replace(".", ",");
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const date = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  const header = ["Data lekcji", "Uczeń", "Przedmiot", "Status", "Cena brutto (zł)", "Opłata platformy (zł)", "Netto dla Ciebie (zł)", "Data wypłaty", "Wypłacono (zł)"];
  const lines = rows.map((r) =>
    [
      date(r.startsAt),
      esc(r.student),
      esc(r.subject),
      r.completionReason ? `${r.status} (${r.completionReason})` : r.status,
      zl(r.price),
      zl(r.platformFee),
      zl(r.tutorNet),
      r.payoutAt ? date(r.payoutAt) : "",
      r.payoutAmount != null ? zl(r.payoutAmount) : "",
    ].join(";"),
  );
  return `﻿${[header.join(";"), ...lines].join("\r\n")}\r\n`;
}
