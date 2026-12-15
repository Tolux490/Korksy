import type { Metadata } from "next";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Konto zawieszone" };

export default function SuspendedPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-8">
      <Logo />
      <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Konto zawieszone</h1>
      <p className="text-muted-foreground text-sm">
        Twoje konto jest tymczasowo zawieszone. Napisz do nas, a wyjaśnimy sprawę.
      </p>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Wyloguj
        </Button>
      </form>
    </div>
  );
}
