import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin: rozmowa" };

/** Cała rozmowa pary (do oceny zgłoszenia). Tylko odczyt. */
export default async function AdminConversationPage({ params }: PageProps<"/admin/moderacja/rozmowa/[id]">) {
  await requireRole(["admin"]);
  const { id } = await params;
  const db = createAdminClient();
  const { data: conv } = await db
    .from("conversations")
    .select("id, tutor_id, parent_id, contact_unlocked, tutor:tutors(display_name), parent:profiles!conversations_parent_id_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!conv) notFound();
  const { data: messages } = await db
    .from("messages")
    .select("id, sender_id, body, is_masked, reported_at, created_at")
    .eq("conversation_id", id)
    .order("created_at")
    .limit(500);

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/moderacja" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Moderacja
      </Link>
      <h1 className="text-xl font-semibold">
        <Link href={`/admin/uzytkownicy/${conv.parent_id}`} className="underline-offset-4 hover:underline">
          {conv.parent?.full_name}
        </Link>{" "}
        ↔{" "}
        <Link href={`/admin/uzytkownicy/${conv.tutor_id}`} className="underline-offset-4 hover:underline">
          {conv.tutor?.display_name}
        </Link>
      </h1>
      <p className="text-muted-foreground text-sm">{conv.contact_unlocked ? "Kontakt odblokowany (była opłacona lekcja)." : "Kontakt ukryty, bo nie było jeszcze opłaconej lekcji."}</p>
      <ol className="flex flex-col gap-1.5 rounded-xl border p-3 text-sm">
        {(messages ?? []).map((m) => {
          const byTutor = m.sender_id === conv.tutor_id;
          return (
            <li
              key={m.id}
              className={cn("max-w-[85%] rounded-lg px-2.5 py-1.5", byTutor ? "bg-muted self-start" : "self-end border", m.reported_at && "ring-2 ring-red-500/60")}
            >
              <span className="text-muted-foreground block text-[11px]">
                {byTutor ? "korepetytor" : "rodzic"} · {formatLessonTime(m.created_at)}
                {m.is_masked && " · ukryto kontakt"}
                {m.reported_at && " · ZGŁOSZONA"}
              </span>
              <span className="whitespace-pre-line [overflow-wrap:anywhere]">{m.body}</span>
            </li>
          );
        })}
        {(messages ?? []).length === 0 && <li className="text-muted-foreground text-center">Brak wiadomości.</li>}
      </ol>
    </div>
  );
}
