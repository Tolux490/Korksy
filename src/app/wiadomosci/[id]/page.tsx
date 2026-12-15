import { ChevronLeft, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { markConversationRead, MESSAGE_COLUMNS, toChatMessage } from "@/lib/chat";
import { createClient } from "@/lib/supabase/server";
import { BlockButton } from "./block-button";
import { ChatThread } from "./chat-thread";

export const metadata: Metadata = { title: "Rozmowa" };

export default async function ConversationPage({ params }: PageProps<"/wiadomosci/[id]">) {
  const user = await requireRole(["parent", "adult_student", "tutor"]);
  const { id } = await params;
  const supabase = await createClient();

  const { data: conv } = await supabase
    .from("conversations")
    .select("id, tutor_id, parent_id, contact_unlocked")
    .eq("id", id)
    .maybeSingle();
  if (!conv) notFound();

  const isTutor = user.id === conv.tutor_id;
  const partnerId = isTutor ? conv.parent_id : conv.tutor_id;
  const [{ data: messages }, { data: tutor }, { data: names }, { data: block }] = await Promise.all([
    supabase
      .from("messages")
      .select(MESSAGE_COLUMNS)
      .eq("conversation_id", id)
      .order("created_at")
      .limit(200),
    supabase.from("public_tutors").select("display_name, slug").eq("id", conv.tutor_id).maybeSingle(),
    isTutor ? supabase.rpc("conversation_partner_names") : Promise.resolve({ data: [] as { conversation_id: string; first_name: string }[] }),
    supabase.from("user_blocks").select("blocked_id").eq("blocker_id", user.id).eq("blocked_id", partnerId).maybeSingle(),
  ]);
  await markConversationRead(user, id);

  const partner = isTutor
    ? (names?.find((n) => n.conversation_id === id)?.first_name ?? "Rodzic")
    : (tutor?.display_name ?? "Korepetytor");

  return (
    <div className="flex flex-col gap-4">
      <Link href="/wiadomosci" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Wiadomości
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl leading-tight">{partner}</h1>
        <div className="flex items-center gap-3">
          {!isTutor && tutor?.slug && (
            <Link href={`/korepetytor/${tutor.slug}#terminy`} className="text-sm underline underline-offset-4">
              Zarezerwuj lekcję
            </Link>
          )}
          <BlockButton conversationId={id} blocked={!!block} partner={partner} />
        </div>
      </div>
      {!conv.contact_unlocked && (
        <p className="bg-muted text-muted-foreground inline-flex items-start gap-2 rounded-lg px-3 py-2 text-xs">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Do pierwszej opłaconej lekcji ukrywamy numery telefonów, e-maile i linki. Gdy płacisz w aplikacji, oddajemy pieniądze, jeśli korepetytor odwoła lekcję, i pomagamy, gdy coś pójdzie nie tak.
        </p>
      )}
      <ChatThread conversationId={id} userId={user.id} initialMessages={(messages ?? []).map(toChatMessage)} canAttach={conv.contact_unlocked} blocked={!!block} />
    </div>
  );
}
