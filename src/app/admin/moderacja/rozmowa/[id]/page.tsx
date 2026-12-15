import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND_NAME } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ActionForm } from "../../../admin-ui";
import { moderateConversation, resolveMessageReport } from "../../actions";

export const metadata: Metadata = { title: "Admin: rozmowa" };

/**
 * Cała rozmowa pary i decyzje moderacji: przy każdym otwartym zgłoszeniu (zostaw, usuń treść, ostrzeż, zawieś konto)
 * oraz zamknięcie rozmowy. Każda decyzja z powodem trafia do dziennika admina.
 */
export default async function AdminConversationPage({ params }: PageProps<"/admin/moderacja/rozmowa/[id]">) {
  await requireRole(["admin"]);
  const { id } = await params;
  const db = createAdminClient();
  const { data: conv } = await db
    .from("conversations")
    .select("id, tutor_id, parent_id, contact_unlocked, closed_at, closed_reason, tutor:tutors(display_name), parent:profiles!conversations_parent_id_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!conv) notFound();
  const [{ data: messages }, { count: lessons }] = await Promise.all([
    db
      .from("messages")
      .select("id, sender_id, body, is_masked, reported_at, moderated_at, removed_at, created_at, reporter:profiles!messages_reported_by_fkey(full_name)")
      .eq("conversation_id", id)
      .order("created_at")
      .limit(500),
    // lekcje tej pary (rezerwacje tego rodzica u tego korepetytora)
    db
      .from("lessons")
      .select("id, booking:bookings!inner(payer_id)", { count: "exact", head: true })
      .eq("tutor_id", conv.tutor_id)
      .eq("booking.payer_id", conv.parent_id)
      .in("status", ["confirmed", "completed", "paid_out", "disputed"]),
  ]);
  const open = (messages ?? []).filter((m) => m.reported_at && !m.moderated_at);
  const nameOf = (senderId: string) => (senderId === conv.tutor_id ? `korepetytor ${conv.tutor?.display_name ?? ""}` : `rodzic ${conv.parent?.full_name ?? ""}`);

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/moderacja" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Moderacja
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl leading-tight">
          <Link href={`/admin/uzytkownicy/${conv.parent_id}`} className="underline-offset-4 hover:underline">
            {conv.parent?.full_name}
          </Link>{" "}
          ↔{" "}
          <Link href={`/admin/uzytkownicy/${conv.tutor_id}`} className="underline-offset-4 hover:underline">
            {conv.tutor?.display_name}
          </Link>
        </h1>
        <p className="text-muted-foreground text-sm">
          {(messages ?? []).length} wiadomości ·{" "}
          {conv.contact_unlocked ? "kontakt odblokowany (była opłacona lekcja)" : "kontakt ukryty, bo nie było jeszcze opłaconej lekcji"}
          {` · opłacone lekcje tej pary: ${lessons ?? 0}`}
        </p>
        {conv.closed_at && (
          <p className="text-sm font-medium text-red-600">
            Rozmowa zamknięta {formatLessonTime(conv.closed_at)}: {conv.closed_reason}
          </p>
        )}
      </div>

      <ol className="flex flex-col gap-1.5 rounded-xl border p-3 text-sm">
        {(messages ?? []).map((m) => {
          const byTutor = m.sender_id === conv.tutor_id;
          return (
            <li
              key={m.id}
              id={`m-${m.id}`}
              className={cn(
                "max-w-[85%] rounded-lg px-2.5 py-1.5",
                byTutor ? "bg-muted self-start" : "self-end border",
                m.reported_at && !m.moderated_at && "ring-2 ring-red-500/60",
              )}
            >
              <span className="text-muted-foreground block text-[11px]">
                {byTutor ? "korepetytor" : "rodzic"} · {formatLessonTime(m.created_at)}
                {m.is_masked && " · ukryto kontakt"}
                {m.reported_at && ` · ZGŁOSZONA${m.reporter?.full_name ? ` przez: ${m.reporter.full_name}` : ""}`}
                {m.moderated_at && !m.removed_at && " · rozpatrzona"}
                {m.removed_at && " · USUNIĘTA (oryginał w dzienniku admina)"}
              </span>
              <span className={cn("whitespace-pre-line [overflow-wrap:anywhere]", m.removed_at && "text-muted-foreground italic")}>{m.body}</span>
            </li>
          );
        })}
        {(messages ?? []).length === 0 && <li className="text-muted-foreground text-center">Brak wiadomości.</li>}
      </ol>

      {open.map((m) => (
        <section key={m.id} className="flex flex-col gap-3 rounded-xl border border-red-500/40 p-4 text-sm">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg">Decyzja w sprawie zgłoszenia</h2>
            <p className="whitespace-pre-line [overflow-wrap:anywhere]">„{m.body}”</p>
            <p className="text-muted-foreground text-xs">
              Autor: {nameOf(m.sender_id)} · zgłosił(a): {m.reporter?.full_name ?? "brak"} ·{" "}
              <a href={`#m-${m.id}`} className="underline underline-offset-4">
                pokaż w rozmowie
              </a>
            </p>
          </div>
          <ActionForm action={resolveMessageReport}>
            <input type="hidden" name="messageId" value={m.id} />
            <Input name="comment" placeholder="Powód (przy ostrzeżeniu: treść, którą dostanie autor)" aria-label="Powód" maxLength={1000} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="op" value="keep" variant="outline" size="sm">
                Zostaw bez zmian
              </Button>
              <Button type="submit" name="op" value="warn" variant="outline" size="sm">
                Ostrzeż autora
              </Button>
              <Button type="submit" name="op" value="remove" variant="destructive" size="sm">
                Usuń treść
              </Button>
              <Button type="submit" name="op" value="suspend" variant="destructive" size="sm">
                Zawieś konto autora
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              Usunięcie zostawia w rozmowie informację „Wiadomość usunięta przez zespół {BRAND_NAME}”. Zawieszenie blokuje logowanie; przyszłe lekcje sprawdź na karcie konta.
            </p>
          </ActionForm>
        </section>
      ))}

      <section className="flex flex-col gap-3 rounded-xl border p-4 text-sm">
        <h2 className="text-lg">{conv.closed_at ? "Rozmowa zamknięta" : "Zamknij rozmowę"}</h2>
        <p className="text-muted-foreground text-xs">
          {conv.closed_at
            ? "Żadna ze stron nie może pisać. Lekcje i płatności działają dalej."
            : "Po zamknięciu żadna ze stron nie napisze już w tej rozmowie (np. nękanie, próby obejścia płatności). Lekcje i płatności działają dalej."}
        </p>
        <ActionForm action={moderateConversation}>
          <input type="hidden" name="conversationId" value={conv.id} />
          {conv.closed_at ? (
            <>
              <input type="hidden" name="op" value="reopen" />
              <Input name="comment" placeholder="Notatka (opcjonalnie)" aria-label="Notatka" />
              <Button type="submit" variant="outline" size="sm" className="self-start">
                Otwórz rozmowę ponownie
              </Button>
            </>
          ) : (
            <>
              <input type="hidden" name="op" value="close" />
              <Input name="comment" placeholder="Powód zamknięcia (wymagany)" aria-label="Powód zamknięcia" maxLength={300} />
              <Button type="submit" variant="destructive" size="sm" className="self-start">
                Zamknij rozmowę
              </Button>
            </>
          )}
        </ActionForm>
      </section>
    </div>
  );
}
