"use client";

import { Ban } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setBlocked } from "../actions";

/** Zablokuj / odblokuj osobę z rozmowy (wymóg sklepów: blokowanie przy treściach od użytkowników). */
export function BlockButton({ conversationId, blocked, partner }: { conversationId: string; blocked: boolean; partner: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (!blocked && !confirm(`Zablokować: ${partner}? Nie będziecie mogli do siebie pisać. Zarezerwowane lekcje zostają.`)) return;
        start(async () => {
          const result = await setBlocked(conversationId, !blocked);
          if (result.error) alert(result.error);
        });
      }}
    >
      <Ban aria-hidden /> {blocked ? "Odblokuj" : "Zablokuj"}
    </Button>
  );
}
