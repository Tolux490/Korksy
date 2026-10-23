import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { ROLE_LABELS, USER_ROLES, type UserRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import { AccountForm } from "./account-form";
import { PasswordForm } from "./haslo/password-form";

export const metadata: Metadata = { title: "Moje konto" };

const SHORTCUTS: Partial<Record<UserRole, { href: string; title: string; description: string }[]>> = {
  parent: [
    { href: "/panel/dzieci", title: "Dzieci", description: "Profile uczniów: imię, poziom, cele" },
    { href: "/panel/platnosci", title: "Płatności", description: "Historia i potwierdzenia do pobrania" },
  ],
  adult_student: [{ href: "/panel/platnosci", title: "Płatności", description: "Historia i potwierdzenia do pobrania" }],
  tutor: [
    { href: "/tutor/profil", title: "Profil korepetytora", description: "Opis, przedmioty, ceny, zdjęcie" },
    { href: "/tutor/finanse", title: "Finanse", description: "Zarobki, wypłaty, CSV" },
    { href: "/tutor/plan", title: "Plan Free / Pro", description: "Opłaty platformy i abonament" },
  ],
};

/** Ustawienia konta dla każdej roli: dane, hasło, skróty. */
export default async function AccountPage() {
  const user = await requireRole(USER_ROLES);
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, phone, city, marketing_consent, created_at")
    .eq("id", user.id)
    .single();
  const shortcuts = SHORTCUTS[user.role] ?? [];

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold">Moje konto</h1>
        <p className="text-muted-foreground text-sm">
          {ROLE_LABELS[user.role]}
          {profile?.created_at && ` · z nami od ${formatDate(profile.created_at)}`}
        </p>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="font-medium">Dane</h2>
        <AccountForm
          minor={user.role === "student_minor"}
          values={{
            fullName: profile?.full_name ?? user.fullName,
            email: user.email,
            phone: profile?.phone ?? null,
            city: profile?.city ?? null,
            marketing: profile?.marketing_consent ?? false,
          }}
        />
      </section>

      {shortcuts.length > 0 && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {shortcuts.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3">
                <span className="flex-1">
                  <span className="block text-sm font-medium">{s.title}</span>
                  <span className="text-muted-foreground block text-xs">{s.description}</span>
                </span>
                <ChevronRight className="text-muted-foreground size-4" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="flex max-w-sm flex-col gap-4">
        <h2 className="font-medium">Zmiana hasła</h2>
        <PasswordForm />
      </section>
    </div>
  );
}
