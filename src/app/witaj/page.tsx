import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor, safeNextPath } from "@/lib/roles";
import { CompleteSignupForm } from "./complete-form";

export const metadata: Metadata = { title: "Dokończ rejestrację" };

/** Pierwsze logowanie przez Google / Apple: wybór roli i zgody, potem zwykły panel. */
export default async function WelcomePage({ searchParams }: PageProps<"/witaj">) {
  const user = await getCurrentUser();
  if (!user) redirect("/logowanie");
  if (!user.signupIncomplete) redirect(homePathFor(user.role));
  const next = safeNextPath((await searchParams).next) ?? undefined;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-8">
      <Logo />
      <div className="space-y-1">
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">Jeszcze jeden krok</h1>
        <p className="text-muted-foreground text-sm">Zalogowano jako {user.email}. Powiedz nam, jak chcesz korzystać z Korków.</p>
      </div>
      <CompleteSignupForm name={user.fullName} next={next} />
      <form action={signOut}>
        <button type="submit" className="text-muted-foreground text-sm underline underline-offset-4">
          To nie moje konto, wyloguj
        </button>
      </form>
    </div>
  );
}
