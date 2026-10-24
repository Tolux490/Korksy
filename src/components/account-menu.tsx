"use client";

import { ChevronDown, CreditCard, Heart, LogOut, Repeat, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { signOut } from "@/app/(auth)/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { UserRole } from "@/lib/roles";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

/** Menu konta w nagłówku: dane, ustawienia konta, skróty zależne od roli, wylogowanie. */
export function AccountMenu({ name, email, role, roleLabel }: { name: string; email: string | null; role: UserRole; roleLabel: string }) {
  const [pending, startTransition] = useTransition();
  const firstName = name.split(" ")[0] || "Konto";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="hover:bg-muted data-popup-open:bg-muted flex items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm outline-none focus-visible:ring-2"
        aria-label="Menu konta"
      >
        <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full text-xs font-medium">
          {initials(name)}
        </span>
        <span className="hidden max-w-32 truncate sm:inline">{firstName}</span>
        <ChevronDown className="text-muted-foreground size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 py-1.5">
            <span className="text-foreground truncate text-sm font-medium">{name || "Konto"}</span>
            {email && <span className="truncate font-normal">{email}</span>}
            <span className="font-normal">{roleLabel}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/konto" />}>
          <UserRound aria-hidden /> Moje konto
        </DropdownMenuItem>
        {role !== "admin" && role !== "student_minor" && (
          <DropdownMenuItem render={<Link href="/stale-terminy" />}>
            <Repeat aria-hidden /> Stałe terminy
          </DropdownMenuItem>
        )}
        {(role === "parent" || role === "adult_student") && (
          <>
            <DropdownMenuItem render={<Link href="/panel/ulubieni" />}>
              <Heart aria-hidden /> Ulubieni
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/panel/platnosci" />}>
              <CreditCard aria-hidden /> Płatności
            </DropdownMenuItem>
          </>
        )}
        {role === "tutor" && (
          <>
            <DropdownMenuItem render={<Link href="/tutor/finanse" />}>
              <Wallet aria-hidden /> Finanse
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/tutor/plan" />}>
              <CreditCard aria-hidden /> Plan i wypłaty
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={pending} onClick={() => startTransition(() => signOut())}>
          <LogOut aria-hidden /> {pending ? "Wylogowywanie…" : "Wyloguj"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
