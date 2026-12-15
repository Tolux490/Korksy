import { Search } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";
import { cn } from "@/lib/utils";

const NAV_LINK = "text-foreground/75 hover:text-ink rounded-full px-3 py-2 text-sm font-medium transition-colors";

/** Nagłówek stron dostępnych bez logowania (strona główna, wyszukiwarka, profile, SEO). */
export async function PublicHeader() {
  const user = await getCurrentUser();
  return (
    <header className="bg-background/80 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-30 border-b border-border/60 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Logo />
          <nav className="hidden items-center md:flex" aria-label="Główna">
            <Link href="/szukaj" className={NAV_LINK}>
              Znajdź korepetytora
            </Link>
            <Link href="/rejestracja?rola=tutor" className={NAV_LINK}>
              Dla korepetytorów
            </Link>
          </nav>
        </div>
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Konto">
          <Link
            href="/szukaj"
            aria-label="Szukaj korepetytora"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "md:hidden")}
          >
            <Search className="size-5" aria-hidden />
          </Link>
          {user ? (
            <Link href={homePathFor(user.role)} className={buttonVariants({ size: "sm" })}>
              Mój panel
            </Link>
          ) : (
            <>
              <Link href="/logowanie" className={cn(NAV_LINK, "hidden sm:inline-flex")}>
                Zaloguj się
              </Link>
              <Link href="/logowanie" className={cn(NAV_LINK, "sm:hidden")}>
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
