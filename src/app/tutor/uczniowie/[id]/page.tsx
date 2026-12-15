import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import { lessonStatus } from "@/lib/lesson-status";
import { levelLabel } from "@/lib/levels";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatLessonTime } from "@/lib/time";
import { addDays, toWarsaw } from "@/lib/warsaw-time";
import { StandingForm } from "./standing-form";

export const metadata: Metadata = { title: "Karta ucznia" };

/** Karta ucznia: historia lekcji z notatkami (dla rodzica i prywatnymi). RLS: tylko uczniowie tego korepetytora. */
export default async function TutorStudentPage({ params }: PageProps<"/tutor/uczniowie/[id]">) {
  const user = await requireRole(["tutor"]);
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: pair }, { data: student }, { data: offerings }] = await Promise.all([
    supabase.from("tutor_students").select("source, created_at").eq("tutor_id", user.id).eq("student_id", id).maybeSingle(),
    supabase.from("students").select("first_name, level, goals, notes").eq("id", id).maybeSingle(),
    supabase.from("tutor_offerings").select("id, modes, price_45, price_60, price_90, subject:subjects(name)").eq("tutor_id", user.id),
  ]);
  if (!pair || !student) notFound();

  const { data: lessons } = await supabase
    .from("lessons")
    .select(
      "id, starts_at, status, booking:bookings!lessons_booking_id_fkey(offering:tutor_offerings(subject:subjects(name))), note:lesson_notes(topic, homework, progress), private:lesson_private_notes(body)",
    )
    .eq("tutor_id", user.id)
    .eq("student_id", id)
    .not("status", "in", "(held,expired)")
    .order("starts_at", { ascending: false })
    .limit(100);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/tutor/uczniowie" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Uczniowie
      </Link>
      <section className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">{student.first_name}</h1>
          <Badge variant={pair.source === "own" ? "default" : "secondary"}>{pair.source === "own" ? "własny uczeń" : "z wyszukiwarki"}</Badge>
        </div>
        <p className="text-muted-foreground text-sm">
          {levelLabel(student.level)} · uczy się z Tobą od {formatDate(pair.created_at)}
        </p>
        {student.goals && <p className="text-sm">Cel: {student.goals}</p>}
        {student.notes && <p className="text-sm">Uwagi rodzica: {student.notes}</p>}
      </section>

      <StandingForm
        studentId={id}
        firstDate={addDays(toWarsaw(new Date()).date, 1)}
        offerings={(offerings ?? []).map((o) => ({
          id: o.id,
          subject: o.subject?.name ?? "Lekcja",
          modes: o.modes,
          durations: ([45, 60, 90] as const).filter((d) => o[`price_${d}`] != null),
        }))}
      />
      <Link href="/stale-terminy" className="text-sm underline underline-offset-4">
        Stałe terminy
      </Link>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg">Lekcje ({lessons?.length ?? 0})</h2>
        <ul className="divide-y rounded-xl border text-sm">
          {(lessons ?? []).map((l) => {
            const s = lessonStatus(l.status);
            const note = Array.isArray(l.note) ? l.note[0] : l.note;
            const priv = Array.isArray(l.private) ? l.private[0] : l.private;
            return (
              <li key={l.id}>
                <Link href={`/tutor/lekcje/${l.id}`} className="hover:bg-muted/50 flex flex-col gap-1 px-3 py-2.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium first-letter:uppercase">{formatLessonTime(l.starts_at)}</span>
                    <span className="text-muted-foreground">{l.booking?.offering?.subject?.name}</span>
                    <Badge variant={s.tone} className="ml-auto">
                      {s.label}
                    </Badge>
                  </span>
                  {note?.topic && (
                    <span className="text-muted-foreground text-xs [overflow-wrap:anywhere]">
                      Temat: {note.topic}
                      {note.homework && ` · zadanie: ${note.homework}`}
                      {note.progress && ` · postęp ${note.progress}/5`}
                    </span>
                  )}
                  {priv?.body && <span className="text-xs italic [overflow-wrap:anywhere]">Prywatnie: {priv.body}</span>}
                </Link>
              </li>
            );
          })}
          {(lessons ?? []).length === 0 && <li className="text-muted-foreground px-3 py-4 text-center">Nie ma jeszcze lekcji.</li>}
        </ul>
      </section>
    </div>
  );
}
