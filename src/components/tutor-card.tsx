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
  const modes = tutor.modes?.map((m) => MODES.find((x) => x.value === m)?.label).filter(Boolean);
  return (
    <Link
      href={`/korepetytor/${tutor.slug}`}
      className="hover:bg-muted/50 flex gap-4 rounded-xl border p-4 transition-colors"
    >
      <TutorAvatar name={tutor.display_name} photoUrl={tutor.photo_url} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="font-semibold">{tutor.display_name}</h3>
          {tutor.is_verified && (
            <Badge variant="secondary" className="gap-1">
              <BadgeCheck className="size-3" aria-hidden /> Zweryfikowany
            </Badge>
          )}
          {tutor.is_super && (
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="size-3" aria-hidden /> Superkorepetytor
            </Badge>
          )}
        </div>
        <p className="text-sm">{tutor.subjects?.join(" · ")}</p>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {tutor.city && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" aria-hidden />
              {[tutor.city, tutor.district].filter(Boolean).join(", ")}
              {tutor.distance_km != null && ` · ${tutor.distance_km.toFixed(1).replace(".", ",")} km`}
            </span>
          )}
          {modes && modes.length > 0 && <span>{modes.filter(Boolean).map((m, i) => (i === 0 ? m : m!.charAt(0).toLowerCase() + m!.slice(1))).join(", ")}</span>}
          {tutor.next_slot && (
            <span className="inline-flex items-center gap-1">
              <CalendarCheck className="size-3" aria-hidden />
              najbliżej: {formatLessonTime(tutor.next_slot)}
            </span>
          )}
          {tutor.trial_price_pct != null && (
            <span className="text-emerald-700 dark:text-emerald-400">
              {tutor.trial_price_pct === 0 ? "Darmowa lekcja próbna" : "Lekcja próbna"}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <Rating avg={tutor.rating_avg} count={tutor.rating_count} />
          <span className="text-sm">
            <span className="text-muted-foreground">od </span>
            <span className="font-semibold">{formatPLN(tutor.price_from)}</span>
            <span className="text-muted-foreground"> / 60 min</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
