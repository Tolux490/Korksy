import { ChevronRight, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DELETION_BLOCKERS, deletionBlockers } from "@/lib/account-deletion";
import { requireRole } from "@/lib/auth";
import { ROLE_LABELS, USER_ROLES, type UserRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import { AccountForm } from "./account-form";
import { deleteMyAccount, updateInterests, updateNotificationPrefs } from "./actions";
import { InterestPicker } from "@/components/interest-picker";
import { INTEREST_ROLES, myInterests } from "@/lib/interests";
import { getSubjects } from "@/lib/tutors";
import { CATEGORIES, parsePrefs } from "@/lib/notifications/categories";
import { PasswordForm } from "./haslo/password-form";

export const metadata: Metadata = { title: "Moje konto" };

const SHORTCUTS: Partial<Record<UserRole, { href: string; title: string; description: string }[]>> = {
  parent: [
    { href: "/panel/ulubieni", title: "Ulubieni", description: "Zapisani korepetytorzy" },
    { href: "/panel/dzieci", title: "Dzieci", description: "Profile uczniów: imię, poziom, cele" },
    { href: "/panel/platnosci", title: "Płatności", description: "Historia i potwierdzenia do pobrania" },
  ],
  adult_student: [
    { href: "/panel/ulubieni", title: "Ulubieni", description: "Zapisani korepetytorzy" },
    { href: "/panel/platnosci", title: "Płatności", description: "Historia i potwierdzenia do pobrania" },
  ],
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
    .select("full_name, phone, city, marketing_consent, created_at, notification_prefs")
    .eq("id", user.id)
    .single();
  const shortcuts = SHORTCUTS[user.role] ?? [];
  const canDelete = ["parent", "adult_student", "tutor"].includes(user.role);
  const blockers = canDelete ? await deletionBlockers(user.id) : [];
  const prefs = parsePrefs(profile?.notification_prefs);
  const pickInterests = (INTEREST_ROLES as readonly UserRole[]).includes(user.role);
  const [subjects, interests] = pickInterests ? await Promise.all([getSubjects(), myInterests(supabase, user.id)]) : [[], []];
  const categories = user.role === "admin" ? [] : CATEGORIES.filter((c) => (user.role === "tutor" ? c.forTutor : c.forPayer));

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

      {pickInterests && (
        <section id="przedmioty" className="flex scroll-mt-20 flex-col gap-3">
          <h2 className="font-medium">Przedmioty</h2>
          <ActionForm action={updateInterests} className="flex flex-col gap-3">
            <InterestPicker
              subjects={subjects.map((s) => ({ slug: s.slug, name: s.name }))}
              selected={interests}
              legend={user.role === "parent" ? "Z czego dziecko potrzebuje korepetycji?" : "Z czego potrzebujesz korepetycji?"}
              hint="Te przedmioty pokażemy na początku wyszukiwarki i w aplikacji."
            />
            <Button type="submit" variant="outline" className="self-start">
              Zapisz przedmioty
            </Button>
          </ActionForm>
        </section>
      )}

      {categories.length > 0 && (
        <section id="powiadomienia" className="flex scroll-mt-20 flex-col gap-3">
          <h2 className="font-medium">Powiadomienia</h2>
          <p className="text-muted-foreground text-sm">
            Co ma przychodzić e-mailem i w aplikacji na telefonie. E-maili o rezerwacjach i płatnościach nie da się wyłączyć: to potwierdzenia.
          </p>
          <ActionForm action={updateNotificationPrefs} className="flex flex-col gap-3">
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground text-xs">
                  <tr className="border-b">
                    <th className="px-4 py-2 text-left font-normal">Rodzaj</th>
                    <th className="px-2 py-2 font-normal">E-mail</th>
                    <th className="px-2 py-2 font-normal">Telefon</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2">
                        <span className="block font-medium">{c.title}</span>
                        <span className="text-muted-foreground block text-xs">{c.description}</span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          name={`${c.id}.email`}
                          aria-label={`${c.title}: e-mail`}
                          defaultChecked={c.lockedEmail || (prefs[c.id]?.email ?? true)}
                          disabled={c.lockedEmail}
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input type="checkbox" name={`${c.id}.push`} aria-label={`${c.title}: w telefonie`} defaultChecked={prefs[c.id]?.push ?? true} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button type="submit" variant="outline" className="self-start">
              Zapisz powiadomienia
            </Button>
          </ActionForm>
        </section>
      )}

      <section className="flex max-w-sm flex-col gap-4">
        <h2 className="font-medium">Zmiana hasła</h2>
        <PasswordForm />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Twoje dane</h2>
        <p className="text-muted-foreground text-sm">
          Pobierz kopię wszystkiego, co o Tobie przechowujemy: profil, lekcje, płatności i wiadomości (plik JSON).{" "}
          <Link href="/polityka-prywatnosci" className="underline underline-offset-4">
            Polityka prywatności
          </Link>
        </p>
        <a href="/api/konto/eksport" className={buttonVariants({ variant: "outline", className: "self-start" })}>
          <Download aria-hidden /> Pobierz moje dane
        </a>
      </section>

      {canDelete && (
        <section className="border-destructive/30 flex max-w-xl flex-col gap-3 rounded-xl border p-4">
          <h2 className="font-medium">Usuń konto</h2>
          <p className="text-muted-foreground text-sm">
            Od razu wylogujemy Cię i zablokujemy konto{user.role === "parent" ? " (razem z kontami dzieci)" : ""}. Po 30 dniach usuniemy dane
            osobowe. Historię płatności zachowamy bez imion i opisów, bo wymagają tego przepisy o rachunkowości.
          </p>
          {blockers.length > 0 ? (
            <ul className="text-muted-foreground list-disc pl-5 text-sm">
              {blockers.map((b) => (
                <li key={b}>{DELETION_BLOCKERS[b] ?? b}</li>
              ))}
            </ul>
          ) : (
            <ActionForm action={deleteMyAccount} confirm="Na pewno usunąć konto? Tej operacji nie cofniesz samodzielnie.">
              <Label htmlFor="delete-confirm">Wpisz USUŃ, żeby potwierdzić</Label>
              <Input id="delete-confirm" name="confirm" required autoComplete="off" className="max-w-40" />
              <Button type="submit" variant="destructive" className="self-start">
                Usuń konto
              </Button>
            </ActionForm>
          )}
        </section>
      )}
    </div>
  );
}
