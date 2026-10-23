"use client";

import { Flag, Send } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { APP_TIME_ZONE } from "@/lib/time";
import { cn } from "@/lib/utils";
import { type ChatFormState, fetchNewMessages, flagMessage, postMessage, readConversation } from "../actions";

type Message = NonNullable<ChatFormState["sent"]>;

const POLL_MS = 5000;

function merge(current: Message[], incoming: Message[]): Message[] {
  const fresh = incoming.filter((m) => !current.some((c) => c.id === m.id));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

const timeFormat = new Intl.DateTimeFormat("pl-PL", {
  timeZone: APP_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Wątek z wiadomościami na żywo (Supabase Realtime, RLS: tylko uczestnicy). Wysyła serwer — z maskowaniem. */
export function ChatThread({
  conversationId,
  userId,
  initialMessages,
}: {
  conversationId: string;
  userId: string;
  initialMessages: Message[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [state, action, pending] = useActionState<ChatFormState, FormData>(async (prev, formData) => {
    const result = await postMessage(prev, formData);
    // własna wiadomość od razu na ekranie — nie czekamy na Realtime
    if (result.sent) setMessages((current) => merge(current, [result.sent!]));
    return result;
  }, {});
  const [reported, setReported] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const latest = messages.at(-1)?.created_at ?? "1970-01-01T00:00:00Z";
  const latestRef = useRef(latest);
  useEffect(() => {
    latestRef.current = latest;
  }, [latest]);

  const catchUp = useCallback(async () => {
    const fresh = await fetchNewMessages(conversationId, latestRef.current);
    if (fresh.length === 0) return;
    setMessages((current) => merge(current, fresh));
    if (fresh.some((m) => m.sender_id !== userId)) void readConversation(conversationId);
  }, [conversationId, userId]);

  useEffect(() => {
    const supabase = createClient();
    let live = false;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    // Realtime sprawdza RLS tokenem użytkownika — bez setAuth kanał łączy się jako gość i nic nie dostaje.
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`messages:${conversationId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
          (payload) => {
            const message = payload.new as Message;
            setMessages((current) => merge(current, [message]));
            if (message.sender_id !== userId) void readConversation(conversationId);
          },
        )
        .subscribe((status) => {
          live = status === "SUBSCRIBED";
          if (live) void catchUp();
        });
    });

    // zapas: gdy WebSocket nie działa, dociągamy co kilka sekund i po powrocie do karty
    const timer = setInterval(() => {
      if (!live && document.visibilityState === "visible") void catchUp();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void catchUp();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [conversationId, userId, catchUp]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (!state.error) formRef.current?.reset();
  }, [state]);

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex max-h-[60dvh] min-h-48 flex-col gap-2 overflow-y-auto rounded-xl border p-3" aria-live="polite">
        {messages.length === 0 && <li className="text-muted-foreground m-auto text-sm">Napisz pierwszą wiadomość.</li>}
        {messages.map((m) => {
          const mine = m.sender_id === userId;
          return (
            <li key={m.id} className={cn("group flex max-w-[85%] flex-col gap-0.5", mine ? "items-end self-end" : "items-start self-start")}>
              <div
                className={cn(
                  "rounded-2xl px-3 py-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]",
                  mine ? "bg-primary text-primary-foreground" : "bg-muted",
                )}
              >
                {m.body}
              </div>
              <div className="text-muted-foreground flex items-center gap-2 text-[11px]">
                <span>{timeFormat.format(new Date(m.created_at))}</span>
                {!mine &&
                  (reported[m.id] ? (
                    <span>{reported[m.id]}</span>
                  ) : (
                    <button
                      type="button"
                      className="inline-flex items-center gap-0.5 opacity-60 hover:opacity-100"
                      onClick={async () => {
                        const r = await flagMessage(m.id);
                        setReported((prev) => ({ ...prev, [m.id]: r.message ?? r.error ?? "" }));
                      }}
                    >
                      <Flag className="size-3" aria-hidden /> zgłoś
                    </button>
                  ))}
              </div>
            </li>
          );
        })}
        <div ref={bottomRef} />
      </ol>

      <form ref={formRef} action={action} className="flex items-end gap-2">
        <input type="hidden" name="conversationId" value={conversationId} />
        <Textarea
          name="body"
          rows={2}
          required
          maxLength={4000}
          placeholder="Napisz wiadomość…"
          aria-label="Treść wiadomości"
          className="flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <Button type="submit" size="icon-lg" disabled={pending} aria-label="Wyślij">
          <Send />
        </Button>
      </form>
      <FormMessage {...state} />
    </div>
  );
}
