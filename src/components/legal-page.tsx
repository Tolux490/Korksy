import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { LEGAL } from "@/lib/legal";

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

/** Strona dokumentu prawnego: numerowane sekcje, akapity i listy. */
export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] leading-tight sm:text-3xl">{title}</h1>
          <p className="text-muted-foreground text-sm">Obowiązuje od {LEGAL.updatedAt}</p>
        </div>
        {LEGAL.DRAFT && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            Wersja robocza. Treść czeka na sprawdzenie przez prawnika i uzupełnienie danych firmy.
          </p>
        )}
        <p className="text-sm leading-relaxed">{intro}</p>
        <ol className="flex flex-col gap-6">
          {sections.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2">
              <h2 className="text-lg">
                {i + 1}. {s.title}
              </h2>
              {s.paragraphs?.map((p) => (
                <p key={p} className="text-sm leading-relaxed">
                  {p}
                </p>
              ))}
              {s.items && (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">
                  {s.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground text-sm">
          Zobacz też:{" "}
          <Link href="/regulamin" className="underline underline-offset-4">
            Regulamin
          </Link>
          {" · "}
          <Link href="/polityka-prywatnosci" className="underline underline-offset-4">
            Polityka prywatności
          </Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
