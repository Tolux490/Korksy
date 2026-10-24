"use client";

import { FileText, Flag, Loader2, Paperclip, Send, X } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ChatAttachment } from "@/lib/chat";
import { createClient } from "@/lib/supabase/client";
import { APP_TIME_ZONE } from "@/lib/time";
import { cn } from "@/lib/utils";
import { type ChatFormState, fetchNewMessages, flagMessage, postMessage, readConversation, startAttachmentUpload } from "../actions";

type Message = NonNullable<ChatFormState["sent"]>;

// te same wartości co w src/lib/chat.ts (moduł serwerowy)
const ATTACHMENT_ONLY_BODY = "Załącznik";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.txt,.docx";
const MAX_FILES = 3;

const fileSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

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
  canAttach,
  blocked = false,
}: {
  conversationId: string;
  userId: string;
  initialMessages: Message[];
  canAttach: boolean;
  /** zablokowałem drugą osobę: zamiast pola wiadomości informacja */
  blocked?: boolean;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [files, setFiles] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, action, pending] = useActionState<ChatFormState, FormData>(async (prev, formData) => {
    const result = await postMessage(prev, formData);
    // własna wiadomość od razu na ekranie — nie czekamy na Realtime
    if (result.sent) {
      setMessages((current) => merge(current, [result.sent!]));
      setFiles([]);
    }
    return result;
  }, {});

  // plik idzie z przeglądarki prosto do prywatnego Storage przez jednorazowy podpisany link
  async function upload(list: FileList | null) {
    setUploadError(null);
    const chosen = Array.from(list ?? []).slice(0, MAX_FILES - files.length);
    if (!chosen.length) return;
    setUploading(true);
    const supabase = createClient();
    for (const file of chosen) {
      const ticket = await startAttachmentUpload(conversationId, { name: file.name, size: file.size, type: file.type });
      if ("error" in ticket) {
        setUploadError(ticket.error);
        break;
      }
      const { error } = await supabase.storage.from("chat-attachments").uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
      if (error) {
        setUploadError("Nie udało się wysłać pliku. Spróbuj ponownie.");
        break;
      }
      setFiles((current) => [...current, { path: ticket.path, name: file.name, size: file.size, type: file.type }]);
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }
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
                  "flex flex-col gap-1.5 rounded-2xl px-3 py-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]",
                  mine ? "bg-primary text-primary-foreground" : "bg-muted",
                )}
              >
                {!(m.body === ATTACHMENT_ONLY_BODY && m.attachments?.length) && <span>{m.body}</span>}
                {(m.attachments ?? []).map((a, i) =>
                  a.type.startsWith("image/") && a.type !== "image/heic" ? (
                    // zdjęcie (np. notatki): miniatura, kliknięcie otwiera pełny rozmiar
                    <a key={a.path} href={`/api/zalaczniki/${m.id}/${i}`} target="_blank" rel="noreferrer" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element -- podpisany link z prywatnego bucketu, bez optymalizacji Next */}
                      <img src={`/api/zalaczniki/${m.id}/${i}`} alt={a.name} loading="lazy" className="max-h-60 max-w-full rounded-lg object-cover" />
                    </a>
                  ) : (
                  <a
                    key={a.path}
                    href={`/api/zalaczniki/${m.id}/${i}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 underline underline-offset-4"
                  >
                    <FileText className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">{a.name}</span>
                    <span className="shrink-0 opacity-70">{fileSize(a.size)}</span>
                  </a>
                  ),
                )}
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

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.path} className="bg-muted inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-xs">
              <FileText className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{f.name}</span>
              <button
                type="button"
                className="hover:bg-background rounded-full p-0.5"
                aria-label={`Usuń ${f.name}`}
                onClick={() => setFiles((current) => current.filter((c) => c.path !== f.path))}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {blocked ? (
        <p className="bg-muted text-muted-foreground rounded-lg px-3 py-2 text-sm">
          Zablokowano tę osobę. Nie możecie do siebie pisać. Możesz ją odblokować przyciskiem u góry.
        </p>
      ) : (
        <form ref={formRef} action={action} className="flex items-end gap-2">
          <input type="hidden" name="conversationId" value={conversationId} />
          <input type="hidden" name="attachments" value={JSON.stringify(files)} />
          {canAttach && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT}
                multiple
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => void upload(e.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                disabled={uploading || files.length >= MAX_FILES}
                aria-label="Dołącz plik"
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? <Loader2 className="animate-spin" /> : <Paperclip />}
              </Button>
            </>
          )}
          <Textarea
            name="body"
            rows={2}
            required={files.length === 0}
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
          <Button type="submit" size="icon-lg" disabled={pending || uploading} aria-label="Wyślij">
            <Send />
          </Button>
        </form>
      )}
      {uploadError && <FormMessage error={uploadError} />}
      <FormMessage {...state} />
      {!canAttach && <p className="text-muted-foreground text-xs">Pliki (PDF, zdjęcia, DOCX) można wysyłać po pierwszej opłaconej lekcji.</p>}
    </div>
  );
}
