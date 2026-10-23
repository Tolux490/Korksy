import {
  type LucideIcon,
  BarChart3,
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  MessageCircle,
  Search,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import type { UserRole } from "@/lib/roles";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Sekcja z kolejnego etapu (SPEC.md "Plan budowy") — widoczna, ale jeszcze nieaktywna. */
  soon?: boolean;
}

export function navFor(role: UserRole): NavItem[] {
  switch (role) {
    case "tutor":
      return [
        { href: "/tutor", label: "Pulpit", icon: LayoutDashboard },
        { href: "/tutor/kalendarz", label: "Kalendarz", icon: CalendarDays },
        { href: "/tutor/uczniowie", label: "Uczniowie", icon: Users },
        { href: "/wiadomosci", label: "Wiadomości", icon: MessageCircle },
        { href: "/tutor/profil", label: "Profil", icon: UserRound },
      ];
    case "admin":
      return [
        { href: "/admin", label: "Przegląd", icon: BarChart3 },
        { href: "/admin/uzytkownicy", label: "Użytkownicy", icon: Users },
        { href: "/admin/lekcje", label: "Lekcje", icon: CalendarDays },
        { href: "/admin/platnosci", label: "Płatności", icon: CreditCard },
        { href: "/admin/moderacja", label: "Moderacja", icon: ShieldCheck },
      ];
    case "student_minor":
      return [{ href: "/panel", label: "Moje lekcje", icon: CalendarDays }];
    case "adult_student":
      return [
        { href: "/panel", label: "Lekcje", icon: CalendarDays },
        { href: "/szukaj", label: "Szukaj", icon: Search },
        { href: "/wiadomosci", label: "Wiadomości", icon: MessageCircle },
      ];
    case "parent":
      return [
        { href: "/panel", label: "Lekcje", icon: CalendarDays },
        { href: "/panel/dzieci", label: "Dzieci", icon: Users },
        { href: "/szukaj", label: "Szukaj", icon: Search },
        { href: "/wiadomosci", label: "Wiadomości", icon: MessageCircle },
      ];
  }
}
