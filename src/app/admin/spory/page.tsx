import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatPLN } from "@/lib/money/split";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";
import { DisputeDecisionForm } from "./admin-forms";
import { ref } from "@/lib/ref";

export const metadata: Metadata = { title: "Spory" };

const REASONS: Record<string, string> = {
  tutor_no_show: "Korepetytor nie przyszedł",
  lesson_quality: "Lekcja nie odbyła się tak, jak powinna",
  technical: "Problemy techniczne",
  other: "Inny powód",
};

/** Spory i wypłaty (SPEC.md "Panel admina", pkt 4–5). Pełny panel w M8. */
export default async function AdminDisputesPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const { data: disputes } = await supabase
    .from("disputes")
    .select(
      "id, number, reason, description, created_at, opener:profiles!disputes_opened_by_fkey(full_name), lesson:lessons(id, number, starts_at, price, tutor_net, completion_reason, tutor:tutors(display_name, payouts_enabled), student:students(first_name))",
    )
    .eq("status", "open")
    .order("created_at");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Spory</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Otwarte spory ({disputes?.length ?? 0})</h2>
        {(disputes ?? []).length === 0 && <p className="text-muted-foreground text-sm">Brak otwartych sporów.</p>}
        <ul className="flex flex-col gap-4">
          {(disputes ?? []).map((d) => (
            <li key={d.id} className="flex flex-col gap-4 rounded-xl border p-4 md:flex-row">
              <div className="flex flex-1 flex-col gap-1 text-sm">
                <p className="font-medium">
                  <span className="text-muted-foreground font-mono text-xs">{ref("dispute", d.number)}</span> {REASONS[d.reason] ?? d.reason}
                </p>
                <p className="text-muted-foreground">
                  Zgłosił(a): {d.opener?.full_name} · {formatLessonTime(d.created_at)}
                </p>
                {d.description && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">„{d.description}”</p>}
                <p className="text-muted-foreground mt-2">
                  Lekcja {ref("lesson", d.lesson?.number)}: {d.lesson ? formatLessonTime(d.lesson.starts_at) : "brak"} · {d.lesson?.tutor?.display_name} ·{" "}
                  {d.lesson?.student?.first_name}
                  {d.lesson && (
                    <>
                      {" · "}
                      <Link href={`/admin/lekcje/${d.lesson.id}`} className="underline underline-offset-4">
                        szczegóły i czat
                      </Link>
                    </>
                  )}
                </p>
                <p className="text-muted-foreground">
                  Cena {formatPLN(d.lesson?.price ?? 0)} · dla korepetytora {formatPLN(d.lesson?.tutor_net ?? 0)}
                  {!d.lesson?.tutor?.payouts_enabled && " · korepetytor bez aktywnych wypłat Stripe"}
                </p>
              </div>
              <div className="md:w-80">
                <DisputeDecisionForm disputeId={d.id} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
