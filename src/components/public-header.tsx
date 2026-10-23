import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

/** Nagłówek stron dostępnych bez logowania (strona główna, wyszukiwarka, profile, SEO). */
export async function PublicHeader() {
  const user = await getCurrentUser();
  return (
    <header className="bg-background/95 sticky top-0 z-10 border-b backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/szukaj" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Szukaj
          </Link>
          {user ? (
            <Link href={homePathFor(user.role)} className={buttonVariants({ size: "sm" })}>
              Mój panel
            </Link>
          ) : (
            <>
              <Link href="/logowanie" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Zaloguj
              </Link>
              <Link href="/rejestracja" className={buttonVariants({ size: "sm" })}>
                Załóż konto
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
