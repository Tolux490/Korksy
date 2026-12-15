import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { ActionForm } from "../admin-ui";
import { closeMaskedAttempts, closeMessageReport, moderateReview } from "./actions";

export const metadata: Metadata = { title: "Admin: moderacja" };

/**
 * Moderacja (SPEC.md "panel admina" pkt 6): zgłoszone wiadomości (priorytet — bezpieczeństwo małoletnich),
 * zgłoszone opinie, wykryte próby wymiany kontaktu przed 1. lekcją.
 */
export default async function AdminModerationPage() {
  await requireRole(["admin"]);
  const db = createAdminClient();

  const [{ data: reported }, { data: masked }, { data: reviews }, { data: hidden }] = await Promise.all([
    db
      .from("messages")
      .select(
        "id, body, created_at, reported_at, sender:profiles!messages_sender_id_fkey(id, full_name, role), reporter:profiles!messages_reported_by_fkey(full_name), conversation:conversations(id, tutor_id, parent_id)",
      )
      .not("reported_at", "is", null)
      .is("moderated_at", null)
      .order("reported_at"),
    db
      .from("messages")
      .select("id, body, created_at, sender:profiles!messages_sender_id_fkey(id, full_name, role)")
      .eq("is_masked", true)
      .is("moderated_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    db
      .from("reviews")
      .select("id, rating, text, is_hidden, reported_at, tutor:tutors(display_name, slug), author:profiles!reviews_author_id_fkey(full_name)")
      .not("reported_at", "is", null)
      .is("moderated_at", null)
      .order("reported_at"),
    db
      .from("reviews")
      .select("id, rating, text, tutor:tutors(display_name)")
      .eq("is_hidden", true)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  // próby kontaktu zgrupowane po nadawcy
  const bySender = new Map<string, { name: string; role: string; count: number; last: string; sample: string }>();
  for (const m of masked ?? []) {
    if (!m.sender) continue;
    const cur = bySender.get(m.sender.id);
    if (cur) cur.count += 1;
    else bySender.set(m.sender.id, { name: m.sender.full_name, role: m.sender.role, count: 1, last: m.created_at, sample: m.body });
  }
  const attempts = [...bySender].sort((a, b) => b[1].count - a[1].count);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Moderacja</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Zgłoszone wiadomości ({reported?.length ?? 0})</h2>
        <p className="text-muted-foreground text-xs">Priorytet: zgłoszenia dotyczą bezpieczeństwa (m.in. małoletnich). Sprawdź całą rozmowę.</p>
        {(reported ?? []).length === 0 && <p className="text-muted-foreground text-sm">Brak zgłoszeń.</p>}
        <ul className="flex flex-col gap-3">
          {(reported ?? []).map((m) => (
            <li key={m.id} className="flex flex-col gap-3 rounded-xl border border-red-500/40 p-4 text-sm md:flex-row">
              <div className="flex flex-1 flex-col gap-1">
                <p className="whitespace-pre-line [overflow-wrap:anywhere]">„{m.body}”</p>
                <p className="text-muted-foreground text-xs">
                  Od:{" "}
                  <Link href={`/admin/uzytkownicy/${m.sender?.id}`} className="underline underline-offset-4">
                    {m.sender?.full_name}
                  </Link>{" "}
                  ({m.sender?.role}) · {formatLessonTime(m.created_at)} · zgłosił(a) {m.reporter?.full_name ?? "brak"}
                </p>
                {m.conversation && (
                  <Link href={`/admin/moderacja/rozmowa/${m.conversation.id}`} className="self-start text-xs font-medium underline underline-offset-4">
                    Otwórz całą rozmowę i zdecyduj (usuń, ostrzeż, zawieś, zamknij rozmowę)
                  </Link>
                )}
              </div>
              <ActionForm action={closeMessageReport} className="md:w-64">
                <input type="hidden" name="messageId" value={m.id} />
                <Input name="comment" placeholder="Notatka (opcjonalnie)" aria-label="Notatka" />
                <Button type="submit" variant="outline" size="sm" className="self-start">
                  Zostaw bez zmian
                </Button>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Zgłoszone opinie ({reviews?.length ?? 0})</h2>
        {(reviews ?? []).length === 0 && <p className="text-muted-foreground text-sm">Brak zgłoszeń.</p>}
        <ul className="flex flex-col gap-3">
          {(reviews ?? []).map((r) => (
            <li key={r.id} className="flex flex-col gap-3 rounded-xl border p-4 text-sm md:flex-row">
              <div className="flex flex-1 flex-col gap-1">
                <p>
                  <span className="text-amber-500">{"★".repeat(r.rating)}</span> {r.text ?? <span className="text-muted-foreground">(bez treści)</span>}
                </p>
                <p className="text-muted-foreground text-xs">
                  {r.author?.full_name} o{" "}
                  <Link href={`/korepetytor/${r.tutor?.slug}`} className="underline underline-offset-4">
                    {r.tutor?.display_name}
                  </Link>
                  {r.is_hidden && " · ukryta"}
                </p>
              </div>
              <ActionForm action={moderateReview} className="md:w-72">
                <input type="hidden" name="reviewId" value={r.id} />
                <Input name="comment" placeholder="Powód (wymagany przy ukryciu)" aria-label="Powód" />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" name="op" value="hide" variant="destructive" size="sm">
                    Ukryj
                  </Button>
                  <Button type="submit" name="op" value="close" variant="outline" size="sm">
                    Zostaw
                  </Button>
                </div>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Próby podania kontaktu przed 1. lekcją ({attempts.length} osób)</h2>
        <p className="text-muted-foreground text-xs">
          Kontakt został już ukryty automatycznie. Kilka prób od jednej osoby to sygnał, że chce ominąć płatność w aplikacji.
        </p>
        {attempts.length === 0 && <p className="text-muted-foreground text-sm">Brak.</p>}
        <ul className="divide-y rounded-xl border text-sm">
          {attempts.map(([senderId, a]) => (
            <li key={senderId} className="flex flex-col gap-2 px-3 py-2.5 md:flex-row md:items-center">
              <div className="flex flex-1 flex-col gap-0.5">
                <span>
                  <Link href={`/admin/uzytkownicy/${senderId}`} className="font-medium underline-offset-4 hover:underline">
                    {a.name}
                  </Link>{" "}
                  <Badge variant={a.count >= 3 ? "destructive" : "secondary"}>{a.count}×</Badge>{" "}
                  <span className="text-muted-foreground text-xs">
                    {a.role} · ostatnio {formatLessonTime(a.last)}
                  </span>
                </span>
                <span className="text-muted-foreground truncate text-xs">„{a.sample}”</span>
              </div>
              <ActionForm action={closeMaskedAttempts}>
                <input type="hidden" name="senderId" value={senderId} />
                <Button type="submit" variant="outline" size="sm">
                  Przejrzane
                </Button>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      {(hidden ?? []).length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg">Ukryte opinie</h2>
          <ul className="divide-y rounded-xl border text-sm">
            {(hidden ?? []).map((r) => (
              <li key={r.id} className="flex flex-col gap-2 px-3 py-2 md:flex-row md:items-center">
                <span className="flex-1">
                  {"★".repeat(r.rating)} {r.text} <span className="text-muted-foreground">· {r.tutor?.display_name}</span>
                </span>
                <ActionForm action={moderateReview}>
                  <input type="hidden" name="reviewId" value={r.id} />
                  <input type="hidden" name="op" value="restore" />
                  <Button type="submit" variant="outline" size="sm">
                    Przywróć
                  </Button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
