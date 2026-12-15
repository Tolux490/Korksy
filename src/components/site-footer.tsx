import Link from "next/link";
import { Logo } from "@/components/logo";
import { BRAND_NAME } from "@/lib/brand";
import { LEGAL } from "@/lib/legal";

const COLUMNS = [
  {
    title: "Dla uczniów i rodziców",
    links: [
      { href: "/szukaj", label: "Znajdź korepetytora" },
      { href: "/szukaj?forma=online", label: "Lekcje online" },
      { href: "/rejestracja", label: "Załóż konto" },
    ],
  },
  {
    title: "Dla korepetytorów",
    links: [
      { href: "/rejestracja?rola=tutor", label: "Zacznij uczyć" },
      { href: "/logowanie", label: "Zaloguj się" },
    ],
  },
  {
    title: "Informacje",
    links: [
      { href: "/regulamin", label: "Regulamin" },
      { href: "/polityka-prywatnosci", label: "Polityka prywatności" },
    ],
  },
];

/** Stopka stron publicznych. */
export function SiteFooter() {
  return (
    <footer className="bg-card mt-auto border-t">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="text-muted-foreground max-w-xs text-sm">
            Korepetycje z wolnymi terminami w kalendarzu i opiniami po prawdziwych lekcjach.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title} className="flex flex-col gap-3">
            <p className="text-ink text-sm font-semibold">{col.title}</p>
            <ul className="flex flex-col gap-2">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-muted-foreground hover:text-ink text-sm transition-colors">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t">
        <p className="text-muted-foreground mx-auto w-full max-w-6xl px-4 py-5 text-xs sm:px-6">
          © {LEGAL.updatedAt.slice(-4)} {BRAND_NAME}
        </p>
      </div>
    </footer>
  );
}
