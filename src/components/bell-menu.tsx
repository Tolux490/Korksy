"use client";

import { Bell, Settings } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { markNotificationsRead } from "@/components/notification-actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface BellItem {
  id: string;
  title: string;
  when: string;
  read: boolean;
  href: string | null;
}

/** Lista powiadomień pod dzwonkiem; otwarcie oznacza wszystkie jako przeczytane (kropki „nowe” zostają do zamknięcia). */
export function BellMenu({ items, unread }: { items: BellItem[]; unread: number }) {
  const [badge, setBadge] = useState(unread);
  const [prev, setPrev] = useState(unread);
  // nowe powiadomienia po odświeżeniu strony
  if (unread !== prev) {
    setPrev(unread);
    setBadge(unread);
  }

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open && badge > 0) {
          setBadge(0);
          void markNotificationsRead();
        }
      }}
    >
      <DropdownMenuTrigger
        className="hover:bg-muted data-popup-open:bg-muted relative flex size-9 items-center justify-center rounded-full outline-none focus-visible:ring-2"
        aria-label={badge ? `Powiadomienia, nowe: ${badge}` : "Powiadomienia"}
      >
        <Bell className="size-5" aria-hidden />
        {badge > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-foreground text-sm font-medium">Powiadomienia</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="text-muted-foreground px-2 py-3 text-sm">Brak powiadomień. Tu zobaczysz rezerwacje, przypomnienia, wiadomości i wypłaty.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {items.map((n) => (
              <DropdownMenuItem
                key={n.id}
                disabled={!n.href}
                render={n.href ? <Link href={n.href} /> : undefined}
                className="flex items-start gap-2 py-2"
              >
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-red-600")} aria-hidden />
                <span className="flex min-w-0 flex-col">
                  <span className={cn("text-sm whitespace-normal", !n.read && "font-medium")}>{n.title}</span>
                  <span className="text-muted-foreground text-xs">{n.when}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/konto#powiadomienia" />}>
          <Settings aria-hidden /> Ustawienia powiadomień
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
