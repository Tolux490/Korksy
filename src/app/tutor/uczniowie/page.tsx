import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth";
import { requestTime } from "@/lib/clock";
import { publicEnv } from "@/lib/env";
import { levelLabel } from "@/lib/levels";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import { createInvite, deleteInvite } from "./actions";
import { InviteLink } from "./invite-card";

export const metadata: Metadata = { title: "Uczniowie" };

const DONE = ["completed", "paid_out"];

/** Mini-CRM (SPEC.md "Uczniowie"): lista, źródło, liczba lekcji, saldo pakietu, zaproszenia własnych uczniów. */
export default async function TutorStudentsPage() {
  const user = await requireRole(["tutor"]);
  const supabase = await createClient();

  const [{ data: pairs }, { data: lessons }, { data: packages }, { data: invites }, { data: fees }] = await Promise.all([
    supabase
      .from("tutor_students")
      .select("student_id, source, created_at, student:students(first_name, level)")
      .eq("tutor_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.from("lessons").select("student_id, starts_at, status").eq("tutor_id", user.id).in("status", ["confirmed", "completed", "paid_out", "disputed", "scheduled"]),
    supabase.from("package_purchases").select("student_id, lessons_total, lessons_used, valid_until, status").eq("tutor_id", user.id).eq("status", "active"),
    supabase.from("invites").select("id, code, email, created_at, used_at").eq("tutor_id", user.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("settings").select("value").eq("key", "fees").maybeSingle(),
  ]);

  const stats = new Map<string, { done: number; last: string | null; next: string | null }>();
  const now = new Date(requestTime()).toISOString();
  for (const l of lessons ?? []) {
    const s = stats.get(l.student_id) ?? { done: 0, last: null, next: null };
    if (DONE.includes(l.status)) {
      s.done += 1;
      if (!s.last || l.starts_at > s.last) s.last = l.starts_at;
    } else if (l.starts_at > now && (!s.next || l.starts_at < s.next)) s.next = l.starts_at;
    stats.set(l.student_id, s);
  }
  const packageOf = new Map((packages ?? []).map((p) => [p.student_id, p]));

  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const openInvites = await Promise.all(
    (invites ?? [])
      .filter((i) => !i.used_at)
      .map(async (i) => {
        const url = `${appUrl}/z/${i.code}`;
        return { ...i, url, qr: await QRCode.toString(url, { type: "svg", margin: 1 }) };
      }),
  );
  const ownFee = (fees?.value as { free_own?: { rate_bps: number; fixed_grosze: number } } | null)?.free_own;

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Uczniowie</h1>

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="text-lg">Zaproś własnego ucznia</h2>
        <p className="text-muted-foreground text-sm">
          Uczeń, który przyjdzie z Twojego zaproszenia, płaci niższą opłatę platformy
          {ownFee ? `: ${ownFee.rate_bps / 100}% + ${(ownFee.fixed_grosze / 100).toFixed(2).replace(".", ",")} zł` : ""} zamiast zwykłej prowizji. Każdy link działa dla jednego ucznia. Uczniowie, którzy znaleźli Cię w wyszukiwarce, zostają przy zwykłej prowizji.
        </p>
        <ActionForm action={createInvite} className="max-w-md">
          <div className="flex gap-2">
            <Input name="label" placeholder="Dla kogo? Na przykład Ola, 2 LO (opcjonalnie)" aria-label="Opis zaproszenia" maxLength={120} />
            <Button type="submit">Utwórz link</Button>
          </div>
        </ActionForm>
        {openInvites.length > 0 && (
          <ul className="flex flex-col gap-3">
            {openInvites.map((i) => (
              <li key={i.id} className="flex flex-col gap-1.5 border-t pt-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {i.email || "Zaproszenie"} <span className="text-muted-foreground text-xs">· {formatDate(i.created_at)}</span>
                  </span>
                  <form action={deleteInvite}>
                    <input type="hidden" name="inviteId" value={i.id} />
                    <Button type="submit" variant="ghost" size="sm">
                      Usuń
                    </Button>
                  </form>
                </div>
                <InviteLink url={i.url} qrSvg={i.qr} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Twoi uczniowie ({pairs?.length ?? 0})</h2>
        {(pairs ?? []).length === 0 && <p className="text-muted-foreground text-sm">Zobaczysz ich tu po pierwszej rezerwacji albo po przyjęciu zaproszenia.</p>}
        <ul className="divide-y rounded-xl border">
          {(pairs ?? []).map((p) => {
            const s = stats.get(p.student_id);
            const pkg = packageOf.get(p.student_id);
            return (
              <li key={p.student_id}>
                <Link href={`/tutor/uczniowie/${p.student_id}`} className="hover:bg-muted/50 flex flex-col gap-1 px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-3">
                  <span className="flex-1">
                    <span className="font-medium">{p.student?.first_name}</span>
                    {p.student?.level && <span className="text-muted-foreground"> · {levelLabel(p.student.level)}</span>}
                  </span>
                  <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span>{s?.done ?? 0} odbytych</span>
                    {s?.last && <span>ostatnia {formatDate(s.last)}</span>}
                    {s?.next && <span>następna {formatDate(s.next)}</span>}
                    {pkg && (
                      <span>
                        pakiet {pkg.lessons_total - pkg.lessons_used}/{pkg.lessons_total}
                      </span>
                    )}
                    <Badge variant={p.source === "own" ? "default" : "secondary"}>{p.source === "own" ? "własny" : "z wyszukiwarki"}</Badge>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
