import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { TutorAvatar } from "@/components/tutor-avatar";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PAYER_ROLES, type UserRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = { title: "Zaproszenie od korepetytora", robots: { index: false } };

/** Strona zaproszenia własnego ucznia (SPEC.md: korki.pl/z/[kod]). Kod czyta serwer — tabela invites nie jest publiczna. */
export default async function InvitePage({ params }: PageProps<"/z/[kod]">) {
  const { kod } = await params;
  const valid = /^[A-Za-z0-9]{6,16}$/.test(kod);
  const { data: invite } = valid
    ? await createAdminClient()
        .from("invites")
        .select("code, used_at, tutor:tutors(slug, display_name, photo_url, status, offerings:tutor_offerings(subject:subjects(name)))")
        .eq("code", kod)
        .maybeSingle()
    : { data: null };
  const user = await getCurrentUser();
  const tutor = invite?.tutor;
  const usable = !!invite && !invite.used_at && tutor?.status === "active";
  const isPayer = !!user && PAYER_ROLES.includes(user.role as (typeof PAYER_ROLES)[number]);

  const { data: students } = isPayer
    ? await (await createClient()).from("students").select("id, first_name").eq("parent_id", user!.id).order("created_at")
    : { data: [] };
  const direct = !(await getSettings()).online_payments;
  const next = encodeURIComponent(`/z/${kod}`);

  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
        {!usable || !tutor ? (
          <>
            <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Zaproszenie nieaktywne</h1>
            <p className="text-muted-foreground text-sm">
              Ten link został już wykorzystany albo nie istnieje. Poproś korepetytora o nowy albo znajdź go w{" "}
              <Link href="/szukaj" className="underline underline-offset-4">
                wyszukiwarce
              </Link>
              .
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <TutorAvatar name={tutor.display_name} photoUrl={tutor.photo_url} size="lg" />
              <div>
                <p className="text-muted-foreground text-sm">Zaproszenie na lekcje od</p>
                <h1 className="text-[1.75rem] leading-tight sm:text-3xl">{tutor.display_name}</h1>
                <p className="text-muted-foreground text-sm">{[...new Set(tutor.offerings.map((o) => o.subject?.name))].filter(Boolean).join(", ")}</p>
              </div>
            </div>
            <p className="text-sm">
              {direct
                ? "Lekcje rezerwujesz w aplikacji, a za lekcję płacisz bezpośrednio korepetytorowi. Dostajesz przypomnienia i notatki z lekcji."
                : "Lekcje rezerwujesz i opłacasz w aplikacji: BLIK-iem, kartą albo przelewem. Dostajesz przypomnienia i notatki z lekcji, a gdy korepetytor odwoła lekcję, oddajemy pieniądze."}
            </p>

            {!user ? (
              <div className="flex flex-wrap gap-2">
                <Link href={`/rejestracja?next=${next}`} className={buttonVariants()}>
                  Załóż konto
                </Link>
                <Link href={`/logowanie?next=${next}`} className={buttonVariants({ variant: "outline" })}>
                  Mam już konto
                </Link>
              </div>
            ) : isPayer ? (
              <AcceptInviteForm code={kod} students={students ?? []} />
            ) : (
              <p className="text-muted-foreground text-sm">
                Zaproszenie przyjmuje konto rodzica albo ucznia 18+ (jesteś zalogowany jako {roleName(user.role)}).
              </p>
            )}
          </>
        )}
      </main>
    </>
  );
}

function roleName(role: UserRole) {
  return role === "tutor" ? "korepetytor" : role === "admin" ? "admin" : "konto dziecka";
}
