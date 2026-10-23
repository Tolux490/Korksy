import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { requireRole } from "@/lib/auth";
import { lessonStatus } from "@/lib/lesson-status";
import { formatPLN } from "@/lib/money/split";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatLessonTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ActionForm } from "../../admin-ui";
import { setLessonStatus } from "../actions";
import { ref } from "@/lib/ref";

export const metadata: Metadata = { title: "Admin: lekcja" };

const SETTABLE = ["confirmed", "cancelled", "completed", "disputed", "refunded", "paid_out"] as const;

/** Karta lekcji dla admina: dane, historia statusów, pieniądze, spór, czat pary (SPEC.md pkt 3–4). */
export default async function AdminLessonPage({ params }: PageProps<"/admin/lekcje/[id]">) {
  await requireRole(["admin"]);
  const { id } = await params;
  const db = createAdminClient();

  const { data: lesson } = await db
    .from("lessons")
    .select(
      "id, number, starts_at, ends_at, status, completion_reason, mode, address, price, platform_fee, tutor_net, tutor_id, payment_id, package_purchase_id, student:students(first_name, parent_id), tutor:tutors(display_name), booking:bookings!lessons_booking_id_fkey(id, type, notes, payer_id, offering:tutor_offerings(subject:subjects(name)))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!lesson) notFound();

  const payerId = lesson.booking?.payer_id ?? lesson.student?.parent_id ?? null;
  const [{ data: events }, { data: payment }, { data: refunds }, { data: transfer }, { data: disputes }, { data: conversation }, { data: payer }] =
    await Promise.all([
      db.from("lesson_events").select("id, from_status, to_status, reason, created_at, actor:profiles(full_name)").eq("lesson_id", id).order("created_at"),
      lesson.payment_id
        ? db.from("payments").select("id, number, amount, status, method, stripe_payment_intent_id, needs_attention").eq("id", lesson.payment_id).maybeSingle()
        : Promise.resolve({ data: null }),
      db.from("refunds").select("id, number, amount, reason, stripe_refund_id, created_at").eq("lesson_id", id),
      db.from("transfers").select("number, amount, status, stripe_transfer_id, created_at").eq("lesson_id", id).maybeSingle(),
      db.from("disputes").select("id, number, reason, description, status, resolution_amount, created_at").eq("lesson_id", id).order("created_at"),
      payerId ? db.from("conversations").select("id").eq("tutor_id", lesson.tutor_id).eq("parent_id", payerId).maybeSingle() : Promise.resolve({ data: null }),
      payerId ? db.from("profiles").select("full_name").eq("id", payerId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
  const { data: messages } = conversation
    ? await db.from("messages").select("id, sender_id, body, is_masked, reported_at, created_at").eq("conversation_id", conversation.id).order("created_at", { ascending: false }).limit(50)
    : { data: [] };

  const { data: walletCredits } = await db.from("wallet_entries").select("amount, kind, created_at").eq("lesson_id", id);
  const status = lessonStatus(lesson.status);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/lekcje" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Lekcje
      </Link>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold first-letter:uppercase">{formatLessonTime(lesson.starts_at)}</h1>
          <span className="text-muted-foreground font-mono text-sm">{ref("lesson", lesson.number)}</span>
          <Badge variant={status.tone}>{lesson.status}</Badge>
          {lesson.completion_reason && <Badge variant="outline">{lesson.completion_reason}</Badge>}
        </div>
        <p className="text-sm">
          {[lesson.booking?.offering?.subject?.name, lesson.booking?.type, lesson.package_purchase_id ? "z pakietu" : null, lesson.mode]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="text-sm">
          Korepetytor:{" "}
          <Link href={`/admin/uzytkownicy/${lesson.tutor_id}`} className="underline underline-offset-4">
            {lesson.tutor?.display_name}
          </Link>{" "}
          · Uczeń: {lesson.student?.first_name} · Płaci:{" "}
          {payerId ? (
            <Link href={`/admin/uzytkownicy/${payerId}`} className="underline underline-offset-4">
              {payer?.full_name ?? "brak"}
            </Link>
          ) : (
            "brak"
          )}
        </p>
        <p className="text-muted-foreground text-sm">
          Cena {formatPLN(lesson.price)} · prowizja {formatPLN(lesson.platform_fee ?? 0)} · dla korepetytora {formatPLN(lesson.tutor_net ?? 0)}
        </p>
        {lesson.booking?.notes && <p className="text-sm [overflow-wrap:anywhere]">Wiadomość przy rezerwacji: „{lesson.booking.notes}”</p>}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
          <h2 className="font-medium">Pieniądze</h2>
          {payment ? (
            <p>
              Płatność <span className="font-mono">{ref("payment", payment.number)}</span> · {formatPLN(payment.amount)} · {payment.status} · {payment.method ?? "brak"}
              {payment.needs_attention && <Badge variant="destructive" className="ml-2">wymaga uwagi</Badge>}
              <br />
              <span className="text-muted-foreground font-mono text-xs">{payment.stripe_payment_intent_id}</span>
            </p>
          ) : (
            <p className="text-muted-foreground">Brak płatności{lesson.package_purchase_id ? " (lekcja z pakietu)" : ""}.</p>
          )}
          {(refunds ?? []).map((r) => (
            <p key={r.id}>
              Zwrot <span className="font-mono">{ref("refund", r.number)}</span> · {formatPLN(r.amount)} · {r.reason ?? "brak"} · {formatLessonTime(r.created_at)}
            </p>
          ))}
          {(walletCredits ?? []).map((w, i) => (
            <p key={i}>
              {w.amount > 0 ? "Zwrot na saldo" : "Opłacono z salda"} {formatPLN(Math.abs(w.amount))} · {formatLessonTime(w.created_at)}
            </p>
          ))}
          {transfer && (
            <p>
              Wypłata <span className="font-mono">{ref("transfer", transfer.number)}</span> · {formatPLN(transfer.amount)} · {transfer.status} · {formatLessonTime(transfer.created_at)}
            </p>
          )}
        </section>

        <section className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
          <h2 className="font-medium">Historia statusów</h2>
          <ol className="flex flex-col gap-1">
            {(events ?? []).map((e) => (
              <li key={e.id}>
                <span className="font-mono text-xs">
                  {e.from_status ?? "brak"} → {e.to_status}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · {formatLessonTime(e.created_at)} · {e.actor?.full_name ?? "system"}
                </span>
                {e.reason && <span className="block [overflow-wrap:anywhere] text-xs">{e.reason}</span>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      {(disputes ?? []).length > 0 && (
        <section className="flex flex-col gap-2 rounded-xl border border-amber-500/40 p-4 text-sm">
          <h2 className="font-medium">Zgłoszenia problemu</h2>
          {(disputes ?? []).map((d) => (
            <div key={d.id}>
              <p>
                <span className="font-mono">{ref("dispute", d.number)}</span> · {d.reason} · <span className="font-medium">{d.status}</span>
                {d.resolution_amount != null && ` · zwrot ${formatPLN(d.resolution_amount)}`} · {formatLessonTime(d.created_at)}
              </p>
              {d.description && <p className="text-muted-foreground [overflow-wrap:anywhere]">„{d.description}”</p>}
            </div>
          ))}
          {(disputes ?? []).some((d) => d.status === "open") && (
            <Link href="/admin/spory" className="underline underline-offset-4">
              Rozstrzygnij w Sporach
            </Link>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Czat rodzica z korepetytorem (ostatnie 50)</h2>
        {(messages ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">Brak wiadomości.</p>
        ) : (
          <ol className="flex max-h-96 flex-col-reverse gap-1.5 overflow-y-auto rounded-xl border p-3 text-sm">
            {(messages ?? []).map((m) => {
              const byTutor = m.sender_id === lesson.tutor_id;
              return (
                <li key={m.id} className={cn("max-w-[85%] rounded-lg px-2.5 py-1.5", byTutor ? "bg-muted self-start" : "self-end border")}>
                  <span className="text-muted-foreground block text-[11px]">
                    {byTutor ? "korepetytor" : "rodzic"} · {formatLessonTime(m.created_at)}
                    {m.is_masked && " · ukryto kontakt"}
                    {m.reported_at && " · ZGŁOSZONA"}
                  </span>
                  <span className="whitespace-pre-line [overflow-wrap:anywhere]">{m.body}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-2 rounded-xl border p-4">
        <h2 className="font-medium">Ręczna zmiana statusu</h2>
        <p className="text-muted-foreground text-xs">
          Zmienia tylko status i historię, bez zwrotów ani wypłat w Stripe. Komentarz trafia do historii lekcji i logu audytu.
        </p>
        <ActionForm action={setLessonStatus} confirm="Zmienić status lekcji ręcznie?" className="max-w-md">
          <input type="hidden" name="lessonId" value={id} />
          <Label htmlFor="status">Nowy status</Label>
          <NativeSelect id="status" name="status" defaultValue="" required>
            <option value="" disabled>
              Wybierz…
            </option>
            {SETTABLE.filter((s) => s !== lesson.status).map((s) => (
              <option key={s} value={s}>
                {lessonStatus(s).label} ({s})
              </option>
            ))}
          </NativeSelect>
          <Label htmlFor="comment">Komentarz (obowiązkowy)</Label>
          <Textarea id="comment" name="comment" rows={2} required minLength={5} maxLength={1000} />
          <Button type="submit" variant="outline" className="self-start">
            Zmień status
          </Button>
        </ActionForm>
      </section>
    </div>
  );
}
