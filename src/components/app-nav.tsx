"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type NavItem, navFor } from "@/components/nav-config";
import type { UserRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

/** Nawigacja zależna od roli: w nagłówku (md+) albo na dole ekranu (telefon). */
export function AppNav({ role, variant }: { role: UserRole; variant: "top" | "bottom" }) {
  const pathname = usePathname();
  const items = navFor(role);
  // najdłuższy pasujący prefiks, żeby /panel nie świeciło się na /panel/dzieci
  const active = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  if (variant === "top") {
    return (
      <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="Główna nawigacja">
        {items.map((item) => (
          <NavLink key={item.href} item={item} active={item.href === active} variant="top" />
        ))}
      </nav>
    );
  }

  return (
    <nav
      className="bg-background/90 border-border/70 fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden print:hidden"
      aria-label="Nawigacja"
    >
      <ul className="mx-auto flex max-w-md">
        {items.map((item) => (
          <li key={item.href} className="flex-1">
            <NavLink item={item} active={item.href === active} variant="bottom" />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function NavLink({ item, active, variant }: { item: NavItem; active: boolean; variant: "top" | "bottom" }) {
  const Icon = item.icon;
  const className = cn(
    variant === "bottom"
      ? "flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors"
      : "flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
    active
      ? variant === "top"
        ? "bg-secondary text-primary"
        : "text-primary"
      : "text-muted-foreground hover:text-ink",
    item.soon && "opacity-50",
  );
  const icon = <Icon className={variant === "bottom" ? "size-5" : "size-4"} aria-hidden />;

  if (item.soon) {
    return (
      <span className={className} aria-disabled="true" title="Wkrótce">
        {icon}
        {item.label}
      </span>
    );
  }
  return (
    <Link href={item.href} className={className} aria-current={active ? "page" : undefined}>
      {icon}
      {item.label}
    </Link>
  );
}
