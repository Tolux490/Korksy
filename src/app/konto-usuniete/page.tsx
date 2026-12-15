import type { Metadata } from "next";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Konto usunięte" };

export default function DeletedAccountPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-8">
      <Logo />
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Konto zostało usunięte</h1>
      <p className="text-muted-foreground text-sm">
        Nie możesz się już zalogować. Po 30 dniach usuniemy Twoje dane osobowe: imię, telefon, zdjęcia, opisy i treść wiadomości.
        Historię płatności przechowujemy bez danych osobowych, bo wymagają tego przepisy o rachunkowości.
      </p>
      <p className="text-muted-foreground text-sm">Jeśli to pomyłka, napisz do nas w ciągu 30 dni, a przywrócimy konto.</p>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Wyloguj
        </Button>
      </form>
    </div>
  );
}
