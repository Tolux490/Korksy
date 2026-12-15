import type { Metadata } from "next";
import Link from "next/link";
import { FormMessage } from "@/components/form-message";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";

export const metadata: Metadata = { title: "Wiadomości" };

export default async function ConversationsPage({ searchParams }: PageProps<"/wiadomosci">) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const { blad } = await searchParams;
  const supabase = await createClient();
  const isTutor = user.role === "tutor";

  // RLS: tylko własne rozmowy
  const { data: conversations } = await supabase
    .from("conversations")
    .select("id, tutor_id, parent_id, last_message_at, tutor_last_read_at, parent_last_read_at, messages(body, created_at, sender_id)")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { referencedTable: "messages", ascending: false })
    .limit(1, { referencedTable: "messages" });

  // nazwa drugiej strony: korepetytor z widoku publicznego; rodzic — imię z profilu (tutor widzi tylko przez rozmowę)
  const tutorIds = [...new Set((conversations ?? []).map((c) => c.tutor_id))];
  const { data: tutors } = tutorIds.length
    ? await supabase.from("public_tutors").select("id, display_name, photo_url").in("id", tutorIds)
    : { data: [] };
  const tutorById = new Map((tutors ?? []).map((t) => [t.id, t]));
  const { data: parents } = isTutor
    ? await supabase.rpc("conversation_partner_names")
    : { data: [] as { parent_id: string; first_name: string }[] };
  const parentName = new Map((parents ?? []).map((p) => [p.parent_id, p.first_name]));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Wiadomości</h1>
      {blad === "1" && <FormMessage error="Nie udało się rozpocząć rozmowy z tym korepetytorem." />}
      {(conversations ?? []).length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {isTutor ? "Nie masz jeszcze wiadomości od uczniów." : "Wejdź na profil korepetytora i kliknij „Napisz wiadomość”."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {(conversations ?? []).map((c) => {
            const last = c.messages[0];
            const myRead = isTutor ? c.tutor_last_read_at : c.parent_last_read_at;
            const unread = last && last.sender_id !== user.id && (!myRead || last.created_at > myRead);
            const name = isTutor ? (parentName.get(c.parent_id) ?? "Rodzic") : (tutorById.get(c.tutor_id)?.display_name ?? "Korepetytor");
            return (
              <li key={c.id}>
                <Link href={`/wiadomosci/${c.id}`} className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3">
                  <TutorAvatar name={name} photoUrl={isTutor ? null : tutorById.get(c.tutor_id)?.photo_url} className="size-10 text-sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={unread ? "font-semibold" : "font-medium"}>{name}</p>
                      {last && <span className="text-muted-foreground shrink-0 text-xs">{formatLessonTime(last.created_at)}</span>}
                    </div>
                    <p className="text-muted-foreground truncate text-sm">{last?.body ?? "Brak wiadomości"}</p>
                  </div>
                  {unread && <Badge>nowa</Badge>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
