import Form from "next/form";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { CITIES } from "@/lib/geo";
import { getSubjects } from "@/lib/tutors";

const STEPS = [
  { title: "Znajdź", text: "Szukaj po przedmiocie, poziomie, mieście i cenie. Opinie wystawiają tylko osoby po opłaconej lekcji." },
  { title: "Zarezerwuj", text: "Wybierz wolny termin w kalendarzu korepetytora. Bez dzwonienia i pisania." },
  { title: "Zapłać", text: "BLIK, Przelewy24 albo karta. Korepetytor dostaje pieniądze dopiero po lekcji." },
];

export default async function HomePage() {
  const subjects = await getSubjects();

  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-10">
        <section className="flex flex-col gap-5">
          <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
            Znajdź korepetytora <br className="hidden md:block" />
            i umów lekcję online.
          </h1>
          <p className="text-muted-foreground max-w-xl">
            Wybierz sprawdzonego korepetytora, zobacz jego wolne terminy i zapłać BLIK-iem. Przypomnimy Ci o lekcji, a gdy korepetytor ją odwoła, oddamy pieniądze.
          </p>

          <Form action="/szukaj" className="flex max-w-2xl flex-col gap-2 rounded-xl border p-3 sm:flex-row">
            <NativeSelect name="przedmiot" aria-label="Przedmiot" defaultValue="" className="h-10 sm:flex-1">
              <option value="">Przedmiot</option>
              {subjects.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect name="miasto" aria-label="Miasto" defaultValue="" className="h-10 sm:flex-1">
              <option value="">Miasto albo online</option>
              {CITIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" size="lg" className="h-10 px-5">
              Szukaj
            </Button>
          </Form>

          <ul className="flex flex-wrap gap-2" aria-label="Popularne">
            {subjects.slice(0, 6).map((s) => (
              <li key={s.slug}>
                <Link
                  href={`/korepetycje/${s.slug}/warszawa`}
                  className="bg-muted hover:bg-muted/70 rounded-full px-3 py-1 text-sm"
                >
                  {s.name} w Warszawie
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid gap-4 md:grid-cols-3" aria-label="Jak to działa">
          {STEPS.map((step, i) => (
            <div key={step.title} className="rounded-xl border p-4">
              <p className="text-muted-foreground text-sm">Krok {i + 1}</p>
              <h2 className="font-semibold">{step.title}</h2>
              <p className="text-muted-foreground mt-1 text-sm">{step.text}</p>
            </div>
          ))}
        </section>

        <section className="bg-muted flex flex-col items-start gap-3 rounded-xl p-6">
          <h2 className="text-xl font-semibold">Uczysz? Dołącz do nas</h2>
          <p className="text-muted-foreground text-sm">
            Kalendarz, przypomnienia dla uczniów i pewna wypłata. Płacimy Ci także za lekcje odwołane w ostatniej chwili.
          </p>
          <Link href="/rejestracja?rola=tutor" className={buttonVariants()}>
            Zostań korepetytorem
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
