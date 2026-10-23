"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export { ActionForm } from "@/components/action-form";

export const ADMIN_SECTIONS = [
  { href: "/admin", label: "Przegląd" },
  { href: "/admin/uzytkownicy", label: "Użytkownicy" },
  { href: "/admin/weryfikacja", label: "Weryfikacja" },
  { href: "/admin/lekcje", label: "Lekcje" },
  { href: "/admin/spory", label: "Spory" },
  { href: "/admin/platnosci", label: "Płatności" },
  { href: "/admin/moderacja", label: "Moderacja" },
  { href: "/admin/ustawienia", label: "Ustawienia" },
] as const;

/** Zakładki wszystkich sekcji (SPEC.md "panel admina"); na telefonie przewijane w poziomie. */
export function AdminTabs({ counts }: { counts: Partial<Record<string, number>> }) {
  const pathname = usePathname();
  const active = ADMIN_SECTIONS.filter((s) => pathname === s.href || pathname.startsWith(`${s.href}/`)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0]?.href;
  return (
    <nav aria-label="Sekcje panelu admina" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex min-w-max gap-1 border-b">
        {ADMIN_SECTIONS.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              aria-current={s.href === active ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
                s.href === active ? "border-foreground font-medium" : "text-muted-foreground hover:text-foreground border-transparent",
              )}
            >
              {s.label}
              {!!counts[s.href] && (
                <span className="rounded-full bg-amber-500 px-1.5 text-[11px] leading-4 font-medium text-white">{counts[s.href]}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
