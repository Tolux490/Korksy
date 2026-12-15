import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, formatLessonTime } from "@/lib/time";
import { ActionForm } from "../admin-ui";
import { decideVerification } from "./actions";

export const metadata: Metadata = { title: "Admin: weryfikacja" };

const STATUS: Record<string, { label: string; tone: "secondary" | "destructive" | "outline" | "default" }> = {
  approved: { label: "zweryfikowany", tone: "default" },
  needs_changes: { label: "poprawka", tone: "outline" },
  rejected: { label: "odrzucony", tone: "destructive" },
};

/** Kolejka do znaczka „Zweryfikowany” (SPEC.md "panel admina" pkt 2). Superkorepetytor nadaje się automatycznie (ranking). */
export default async function AdminVerificationPage() {
  await requireRole(["admin"]);
  const db = createAdminClient();
  const select =
    "tutor_id, status, review_note, submitted_at, reviewed_at, tutor:tutors(slug, display_name, photo_url, bio, city, status, profile:profiles(full_name))";
  const [{ data: queue }, { data: recent }] = await Promise.all([
    db.from("verifications").select(select).eq("status", "submitted").order("submitted_at"),
    db
      .from("verifications")
      .select(select)
      .in("status", ["approved", "needs_changes", "rejected"])
      .order("reviewed_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Weryfikacja</h1>
      <p className="text-muted-foreground text-sm">
        Profile aktywują się same po kreatorze. Tu nadajesz znaczek „Zweryfikowany” po sprawdzeniu tożsamości i zaświadczenia z rejestru.
      </p>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Do sprawdzenia ({queue?.length ?? 0})</h2>
        {(queue ?? []).length === 0 && <p className="text-muted-foreground text-sm">Kolejka pusta.</p>}
        <ul className="flex flex-col gap-4">
          {(queue ?? []).map((v) => (
            <li key={v.tutor_id} className="flex flex-col gap-4 rounded-xl border p-4 md:flex-row">
              <div className="flex flex-1 gap-3">
                <TutorAvatar name={v.tutor?.display_name ?? "?"} photoUrl={v.tutor?.photo_url ?? null} size="lg" />
                <div className="flex min-w-0 flex-col gap-1 text-sm">
                  <p className="font-medium">
                    {v.tutor?.profile?.full_name} <span className="text-muted-foreground font-normal">· {v.tutor?.city ?? "brak"}</span>
                  </p>
                  <p className="text-muted-foreground text-xs">Wysłano {v.submitted_at && formatLessonTime(v.submitted_at)}</p>
                  {v.tutor?.bio && <p className="line-clamp-3 [overflow-wrap:anywhere]">{v.tutor.bio}</p>}
                  <div className="mt-1 flex flex-wrap gap-3">
                    <a
                      href={`/admin/weryfikacja/dokument/${v.tutor_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline underline-offset-4"
                    >
                      <FileText className="size-4" aria-hidden /> Otwórz dokument
                    </a>
                    <Link href={`/korepetytor/${v.tutor?.slug}`} className="underline underline-offset-4">
                      Profil
                    </Link>
                    <Link href={`/admin/uzytkownicy/${v.tutor_id}`} className="underline underline-offset-4">
                      Konto
                    </Link>
                  </div>
                </div>
              </div>
              <ActionForm action={decideVerification} className="md:w-72">
                <input type="hidden" name="tutorId" value={v.tutor_id} />
                <Label htmlFor={`d-${v.tutor_id}`}>Decyzja</Label>
                <NativeSelect id={`d-${v.tutor_id}`} name="decision" defaultValue="approved">
                  <option value="approved">Akceptuj i nadaj znaczek</option>
                  <option value="needs_changes">Poproś o poprawkę</option>
                  <option value="rejected">Odrzuć</option>
                </NativeSelect>
                <Label htmlFor={`n-${v.tutor_id}`}>Powód (wymagany przy poprawce/odrzuceniu)</Label>
                <Textarea id={`n-${v.tutor_id}`} name="note" rows={2} maxLength={1000} />
                <Button type="submit" className="self-start">
                  Zapisz
                </Button>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Ostatnie decyzje</h2>
        <ul className="divide-y rounded-xl border text-sm">
          {(recent ?? []).map((v) => (
            <li key={v.tutor_id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <Link href={`/admin/uzytkownicy/${v.tutor_id}`} className="font-medium underline-offset-4 hover:underline">
                {v.tutor?.profile?.full_name}
              </Link>
              <Badge variant={STATUS[v.status]?.tone ?? "secondary"}>{STATUS[v.status]?.label ?? v.status}</Badge>
              {v.review_note && <span className="text-muted-foreground [overflow-wrap:anywhere]">{v.review_note}</span>}
              <span className="text-muted-foreground ml-auto text-xs">{v.reviewed_at && formatDate(v.reviewed_at)}</span>
            </li>
          ))}
          {(recent ?? []).length === 0 && <li className="text-muted-foreground px-3 py-4 text-center">Brak.</li>}
        </ul>
      </section>
    </div>
  );
}
