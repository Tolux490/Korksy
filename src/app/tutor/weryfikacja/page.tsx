import { BadgeCheck, ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import { DocumentUpload } from "./document-upload";

export const metadata: Metadata = { title: "Weryfikacja" };

/** Znaczek „Zweryfikowany” (SPEC.md: tożsamość + zaświadczenie z rejestru / o niekaralności). */
export default async function TutorVerificationPage() {
  const user = await requireRole(["tutor"]);
  const supabase = await createClient();
  const { data: v } = await supabase.from("verifications").select("status, review_note, submitted_at, reviewed_at").eq("tutor_id", user.id).maybeSingle();
  const status = v?.status ?? "none";

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <Link href="/tutor/profil" className="text-muted-foreground inline-flex items-center gap-1 text-sm hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Mój profil
      </Link>
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Znaczek „Zweryfikowany”</h1>

      {status === "approved" ? (
        <p className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
          <BadgeCheck className="size-5" aria-hidden /> Twój profil jest zweryfikowany{v?.reviewed_at && ` (od ${formatDate(v.reviewed_at)})`}.
        </p>
      ) : status === "submitted" ? (
        <p className="bg-muted rounded-lg px-3 py-2 text-sm">
          Dokument wysłany {v?.submitted_at && formatDate(v.submitted_at)}. Zwykle sprawdzamy go w 1–2 dni robocze.
        </p>
      ) : (
        <>
          {(status === "needs_changes" || status === "rejected") && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm">
              {status === "needs_changes" ? "Prosimy o poprawkę" : "Weryfikacja odrzucona"}
              {v?.review_note && `: ${v.review_note}`}
            </p>
          )}
          <div className="text-muted-foreground flex flex-col gap-2 text-sm">
            <p>Rodzice częściej wybierają zweryfikowanych korepetytorów. Znaczek widać w wynikach wyszukiwania i na profilu.</p>
            <p>Wgraj jeden plik (PDF, JPG lub PNG, do 10 MB) z:</p>
            <ul className="list-disc pl-5">
              <li>dokumentem tożsamości (możesz zasłonić numer i zdjęcie, zostaw imię i nazwisko),</li>
              <li>zaświadczeniem o niekaralności albo informacją z Rejestru Sprawców Przestępstw na Tle Seksualnym.</li>
            </ul>
            <p>Plik widzi tylko nasz zespół, a każde otwarcie zapisujemy.</p>
          </div>
          <DocumentUpload tutorId={user.id} label={status === "none" ? "Wgraj dokument" : "Wgraj poprawiony dokument"} />
        </>
      )}
    </div>
  );
}
