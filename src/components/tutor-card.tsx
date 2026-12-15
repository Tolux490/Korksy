import { BadgeCheck, CalendarCheck, MapPin, Sparkles } from "lucide-react";
import Link from "next/link";
import { Rating } from "@/components/rating";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Badge } from "@/components/ui/badge";
import { formatPLN } from "@/lib/money/split";
import { MODES } from "@/lib/search-params";
import { formatLessonTime } from "@/lib/time";
import type { SearchResultWithSlot } from "@/lib/tutors";

/** Karta wyniku wyszukiwania (SPEC.md "Wyszukiwarka", pkt 3). */
export function TutorCard({ tutor }: { tutor: SearchResultWithSlot }) {
  const modes = (tutor.modes ?? [])
    .flatMap((m): string[] => {
      const label = MODES.find((x) => x.value === m)?.label;
      return label ? [label] : [];
    })
    .map((m, i) => (i === 0 ? m : m.charAt(0).toLowerCase() + m.slice(1)));
  return (
    <Link
      href={`/korepetytor/${tutor.slug}`}
      className="group bg-card ring-foreground/[0.06] shadow-soft hover:shadow-lift flex flex-col gap-4 rounded-3xl p-4 ring-1 transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 sm:flex-row sm:gap-5 sm:p-5"
    >
      <div className="flex min-w-0 flex-1 gap-4 sm:gap-5">
        <TutorAvatar name={tutor.display_name} photoUrl={tutor.photo_url} className="size-16 rounded-2xl text-lg sm:size-20 sm:text-xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-lg leading-tight">{tutor.display_name}</h3>
            {tutor.is_verified && (
              <span className="text-primary inline-flex items-center gap-1 text-xs font-medium" title="Zweryfikowany">
                <BadgeCheck className="size-4" aria-hidden />
                <span className="sr-only sm:not-sr-only">Zweryfikowany</span>
              </span>
            )}
            {tutor.is_super && (
              <Badge variant="secondary" className="gap-1">
                <Sparkles className="size-3" aria-hidden /> Superkorepetytor
              </Badge>
            )}
          </div>
          {tutor.subjects && tutor.subjects.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {tutor.subjects.map((s) => (
                <li key={s} className="bg-muted text-foreground/80 rounded-full px-2.5 py-0.5 text-xs font-medium">
                  {s}
                </li>
              ))}
            </ul>
          )}
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8rem]">
            {tutor.city && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden />
                {[tutor.city, tutor.district].filter(Boolean).join(", ")}
                {tutor.distance_km != null && ` · ${tutor.distance_km.toFixed(1).replace(".", ",")} km`}
              </span>
            )}
            {modes.length > 0 && <span>{modes.join(", ")}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tutor.next_slot && (
              <span className="bg-secondary text-secondary-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
                <CalendarCheck className="size-3.5" aria-hidden />
                Wolny termin: {formatLessonTime(tutor.next_slot)}
              </span>
            )}
            {tutor.trial_price_pct != null && (
              <span className="bg-highlight text-highlight-foreground rounded-full px-2.5 py-1 text-xs font-medium">
                {tutor.trial_price_pct === 0 ? "Darmowa lekcja próbna" : "Lekcja próbna taniej"}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t pt-3 sm:w-40 sm:flex-col sm:items-end sm:justify-between sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
        <Rating avg={tutor.rating_avg} count={tutor.rating_count} />
        <div className="flex flex-col items-end">
          <span className="text-muted-foreground text-xs">od</span>
          <span className="font-heading text-ink text-2xl leading-none font-medium tracking-tight">{formatPLN(tutor.price_from)}</span>
          <span className="text-muted-foreground text-xs">za 60 min</span>
        </div>
      </div>
    </Link>
  );
}
