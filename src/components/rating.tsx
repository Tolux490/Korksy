import { Star } from "lucide-react";

export function Rating({ avg, count }: { avg: number | null; count: number | null }) {
  if (!avg || !count) return <span className="text-muted-foreground text-sm">Brak opinii</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
      <span className="font-medium">{avg.toFixed(1).replace(".", ",")}</span>
      <span className="text-muted-foreground">({count})</span>
    </span>
  );
}

/** Rozkład gwiazdek (SPEC.md "Opinie"): 5★ → 1★, pasek proporcjonalny do liczby opinii. */
export function RatingDistribution({ counts }: { counts: number[] }) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  return (
    <dl className="flex max-w-xs flex-col gap-1 text-xs">
      {[5, 4, 3, 2, 1].map((stars) => {
        const n = counts[stars - 1] ?? 0;
        return (
          <div key={stars} className="flex items-center gap-2">
            <dt className="text-muted-foreground w-6 shrink-0 tabular-nums">{stars}★</dt>
            <dd className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
              <div className="h-full rounded-full bg-amber-400" style={{ width: `${(n / total) * 100}%` }} />
            </dd>
            <dd className="text-muted-foreground w-6 shrink-0 text-right tabular-nums">{n}</dd>
          </div>
        );
      })}
    </dl>
  );
}
