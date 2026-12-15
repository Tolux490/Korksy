import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { formatPLN } from "@/lib/money/split";
import { parseRef, ref, type RefKind } from "@/lib/ref";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";

export const metadata: Metadata = { title: "Admin: szukaj" };

interface Hit {
  label: string;
  detail: string;
  href: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STRIPE_PREFIXES: Record<string, { table: "payments" | "refunds" | "transfers" | "tutors"; column: string }> = {
  pi_: { table: "payments", column: "stripe_payment_intent_id" },
  ch_: { table: "payments", column: "stripe_charge_id" },
  py_: { table: "payments", column: "stripe_charge_id" },
  cs_: { table: "payments", column: "stripe_checkout_session_id" },
  re_: { table: "refunds", column: "stripe_refund_id" },
  tr_: { table: "transfers", column: "stripe_transfer_id" },
  acct_: { table: "tutors", column: "stripe_account_id" },
};

/**
 * Wyszukiwarka admina: numer (L-1042, P-1001, S-, Z-, W- albo sama liczba), UUID, identyfikator Stripe.
 * Jeden wynik → od razu przejście; e-mail lub imię → lista użytkowników.
 */
export default async function AdminSearchPage({ searchParams }: PageProps<"/admin/szukaj">) {
  await requireRole(["admin"]);
  const { q: raw } = await searchParams;
  const q = typeof raw === "string" ? raw.trim().slice(0, 120) : "";
  if (!q) redirect("/admin");

  const db = createAdminClient();
  const hits: Hit[] = [];
  const lessonHref = (id: string | null | undefined) => (id ? `/admin/lekcje/${id}` : "/admin/lekcje");

  async function byLessonIds(ids: string[], how: string) {
    if (!ids.length) return;
    const { data } = await db
      .from("lessons")
      .select("id, number, starts_at, status, price, tutor:tutors(display_name), student:students(first_name)")
      .in("id", ids);
    for (const l of data ?? []) {
      hits.push({
        label: ref("lesson", l.number),
        detail: `${how} · ${formatLessonTime(l.starts_at)} · ${l.tutor?.display_name} · ${l.student?.first_name} · ${formatPLN(l.price)} · ${l.status}`,
        href: lessonHref(l.id),
      });
    }
  }

  async function payments(filter: { column: string; value: string | number }) {
    const { data } = await db
      .from("payments")
      .select("id, number, amount, status, created_at, payer_id, payer:profiles!payments_payer_id_fkey(full_name), lessons!lessons_payment_id_fkey(id, number)")
      .eq(filter.column, filter.value)
      .limit(5);
    for (const p of data ?? []) {
      const lessons = p.lessons ?? [];
      hits.push({
        label: ref("payment", p.number),
        detail: `Płatność ${formatPLN(p.amount)} · ${p.status} · ${p.payer?.full_name ?? "brak"} · ${formatLessonTime(p.created_at)}${
          lessons.length ? ` · lekcje: ${lessons.map((l) => ref("lesson", l.number)).join(", ")}` : ""
        }`,
        href: lessons.length ? lessonHref(lessons[0].id) : `/admin/uzytkownicy/${p.payer_id}`,
      });
    }
  }

  async function byNumber(kind: RefKind, number: number) {
    if (kind === "lesson") {
      const { data } = await db.from("lessons").select("id").eq("number", number);
      await byLessonIds((data ?? []).map((l) => l.id), "Lekcja");
    } else if (kind === "payment") {
      await payments({ column: "number", value: number });
    } else if (kind === "dispute") {
      const { data } = await db.from("disputes").select("id, number, status, reason, lesson_id").eq("number", number);
      for (const d of data ?? []) hits.push({ label: ref("dispute", d.number), detail: `Spór · ${d.reason} · ${d.status}`, href: lessonHref(d.lesson_id) });
    } else if (kind === "refund") {
      const { data } = await db.from("refunds").select("id, number, amount, reason, lesson_id, payment_id").eq("number", number);
      for (const r of data ?? []) {
        const { data: l } = r.lesson_id ? { data: null } : await db.from("lessons").select("id").eq("payment_id", r.payment_id).limit(1).maybeSingle();
        hits.push({ label: ref("refund", r.number), detail: `Zwrot ${formatPLN(r.amount)} · ${r.reason ?? "brak powodu"}`, href: lessonHref(r.lesson_id ?? l?.id) });
      }
    } else {
      const { data } = await db.from("transfers").select("id, number, amount, status, lesson_id").eq("number", number);
      for (const t of data ?? []) hits.push({ label: ref("transfer", t.number), detail: `Wypłata ${formatPLN(t.amount)} · ${t.status}`, href: lessonHref(t.lesson_id) });
    }
  }

  const parsed = parseRef(q);
  const stripe = Object.entries(STRIPE_PREFIXES).find(([prefix]) => q.startsWith(prefix));

  if (parsed) {
    const kinds: RefKind[] = parsed.kind ? [parsed.kind] : ["lesson", "payment", "dispute", "refund", "transfer"];
    for (const kind of kinds) await byNumber(kind, parsed.number);
  } else if (UUID.test(q)) {
    const [{ data: lesson }, { data: dispute }, { data: profile }] = await Promise.all([
      db.from("lessons").select("id").eq("id", q).maybeSingle(),
      db.from("disputes").select("lesson_id").eq("id", q).maybeSingle(),
      db.from("profiles").select("id, full_name").eq("id", q).maybeSingle(),
    ]);
    if (lesson) await byLessonIds([lesson.id], "Lekcja");
    await payments({ column: "id", value: q });
    if (dispute) await byLessonIds([dispute.lesson_id], "Spór dotyczy lekcji");
    if (profile) hits.push({ label: "Konto", detail: profile.full_name, href: `/admin/uzytkownicy/${profile.id}` });
  } else if (stripe) {
    const [, { table, column }] = stripe;
    if (table === "payments") await payments({ column, value: q });
    else if (table === "tutors") {
      const { data } = await db.from("tutors").select("id, display_name").eq("stripe_account_id", q).maybeSingle();
      if (data) hits.push({ label: "Konto Stripe", detail: data.display_name, href: `/admin/uzytkownicy/${data.id}` });
    } else if (table === "refunds") {
      const { data } = await db.from("refunds").select("number").eq("stripe_refund_id", q).maybeSingle();
      if (data) await byNumber("refund", data.number);
    } else {
      const { data } = await db.from("transfers").select("number").eq("stripe_transfer_id", q).maybeSingle();
      if (data) await byNumber("transfer", data.number);
    }
  } else {
    // e-mail, imię, nazwisko → lista użytkowników z tym filtrem
    redirect(`/admin/uzytkownicy?q=${encodeURIComponent(q)}`);
  }

  if (hits.length === 1) redirect(hits[0].href);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Szukaj: {q}</h1>
      {hits.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nic nie znaleziono. Wpisz numer (np. L-1042, P-1001, S-1001), identyfikator ze Stripe (pi_…, re_…) albo e-mail.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border text-sm">
          {hits.map((h, i) => (
            <li key={`${h.href}-${i}`}>
              <Link href={h.href} className="hover:bg-muted/50 flex flex-col gap-0.5 px-3 py-2.5 sm:flex-row sm:gap-3">
                <span className="w-20 shrink-0 font-mono font-medium">{h.label}</span>
                <span className="text-muted-foreground [overflow-wrap:anywhere]">{h.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
