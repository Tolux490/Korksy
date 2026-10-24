"use client";

import { Heart } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toggleFavorite } from "./actions";

/** Serduszko na profilu: zapis korepetytora na później (lista w Panelu → Ulubieni). */
export function FavoriteButton({ tutorId, saved }: { tutorId: string; saved: boolean }) {
  const [on, setOn] = useOptimistic(saved);
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={on}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOn(!on);
          const result = await toggleFavorite(tutorId, !on);
          if (result.error) alert(result.error);
        })
      }
    >
      <Heart aria-hidden className={cn(on && "fill-red-500 text-red-500")} /> {on ? "W ulubionych" : "Zapisz"}
    </Button>
  );
}
