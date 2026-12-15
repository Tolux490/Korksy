import { BadgeCheck, CalendarCheck, Heart, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Rating } from "@/components/rating";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { favoriteTutorCards } from "@/lib/favorites";
import { formatPLN } from "@/lib/money/split";
import { PAYER_ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";

export const metadata: Metadata = { title: "Ulubieni" };

/** Ulubieni korepetytorzy (serduszko „Zapisz” na profilu; ta sama lista co w aplikacji). */
export default async function FavoritesPage() {
  const user = await requireRole(PAYER_ROLES);
  const tutors = await favoriteTutorCards(await createClient(), user.id);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Ulubieni</h1>
      {tutors.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border p-6">
          <p className="inline-flex items-center gap-2 font-medium">
            <Heart className="size-4" aria-hidden /> Nikogo tu jeszcze nie ma
          </p>
          <p className="text-muted-foreground text-sm">Na profilu korepetytora kliknij „Zapisz”, żeby wrócić do niego później.</p>
          <Link href="/szukaj" className={buttonVariants()}>
            Szukaj korepetytora
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {tutors.map((t) => (
            <li key={t.slug}>
              <Link href={`/korepetytor/${t.slug}`} className="hover:bg-muted/50 flex gap-4 rounded-xl border p-4 transition-colors">
                <TutorAvatar name={t.name} photoUrl={t.photoUrl} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="text-lg">{t.name}</h2>
                    {t.verified && (
                      <Badge variant="secondary" className="gap-1">
                        <BadgeCheck className="size-3" aria-hidden /> Zweryfikowany
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm">{t.subjects.join(" · ")}</p>
                  <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {t.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" aria-hidden />
                        {[t.city, t.district].filter(Boolean).join(", ")}
                      </span>
                    )}
                    {t.nextSlot && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarCheck className="size-3" aria-hidden />
                        najbliżej: {formatLessonTime(t.nextSlot)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <Rating avg={t.rating} count={t.ratingCount} />
                    {t.priceFrom != null && (
                      <span className="text-sm">
                        <span className="text-muted-foreground">od </span>
                        <span className="font-semibold">{formatPLN(t.priceFrom)}</span>
                        <span className="text-muted-foreground"> / 60 min</span>
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
