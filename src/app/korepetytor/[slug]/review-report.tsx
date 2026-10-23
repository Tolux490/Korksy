"use client";

import { Flag } from "lucide-react";
import { useState, useTransition } from "react";
import { reportReview } from "./actions";

/** „Zgłoś” pod opinią → kolejka moderacji w panelu admina. */
export function ReviewReport({ reviewId }: { reviewId: string }) {
  const [result, setResult] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (result) return <span className="text-muted-foreground text-xs">{result}</span>;
  return (
    <button
      type="button"
      disabled={pending}
      className="text-muted-foreground inline-flex items-center gap-0.5 text-xs opacity-70 hover:opacity-100"
      onClick={() =>
        startTransition(async () => {
          const r = await reportReview(reviewId);
          setResult(r.message ?? r.error ?? null);
        })
      }
    >
      <Flag className="size-3" aria-hidden /> zgłoś
    </button>
  );
}
