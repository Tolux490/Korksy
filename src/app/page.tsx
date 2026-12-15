import {
  ArrowRight,
  Atom,
  BellRing,
  BookOpen,
  CalendarDays,
  Check,
  Code2,
  FlaskConical,
  Globe2,
  Landmark,
  Languages,
  Leaf,
  type LucideIcon,
  MessageCircle,
  PenLine,
  Search,
  Sigma,
  Star,
} from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { Button, buttonVariants } from "@/components/ui/button";
import { CITIES } from "@/lib/geo";
import { getSettings } from "@/lib/settings";
import { getSubjects } from "@/lib/tutors";
import { cn } from "@/lib/utils";

const SUBJECT_ICONS: Record<string, LucideIcon> = {
  matematyka: Sigma,
  fizyka: Atom,
  chemia: FlaskConical,
  biologia: Leaf,
  polski: PenLine,
  angielski: Languages,
  niemiecki: Languages,
  hiszpanski: Languages,
  informatyka: Code2,
  historia: Landmark,
  geografia: Globe2,
};

export default async function HomePage() {
  const [subjects, settings] = await Promise.all([getSubjects(), getSettings()]);
  const direct = !settings.online_payments;

  const steps = [
    {
      icon: Search,
      title: "Wybierz korepetytora",
      text: "Filtruj po przedmiocie, poziomie, mieście i cenie. Opinie wystawiają tylko osoby, które miały lekcję.",
    },
    {
      icon: CalendarDays,
      title: "Zarezerwuj termin",
      text: "Widzisz prawdziwe wolne godziny w kalendarzu. Klikasz termin i gotowe, bez dzwonienia.",
    },
    direct
      ? {
          icon: BellRing,
          title: "Przyjdź na lekcję",
          text: "Przypomnimy o lekcji dzień wcześniej. Za lekcję płacisz bezpośrednio korepetytorowi.",
        }
      : {
          icon: BellRing,
          title: "Zapłać i ucz się",
          text: "BLIK, Przelewy24 albo karta. Korepetytor dostaje pieniądze dopiero po lekcji.",
        },
  ];

  return (
    <>
      <PublicHeader />
      <main className="flex flex-col">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(60rem_28rem_at_75%_-10%,oklch(0.93_0.06_160/0.9),transparent_70%)]"
          />
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-12 pb-16 sm:px-6 md:pt-20 lg:grid-cols-[1.1fr_0.9fr] lg:pb-24">
            <div className="flex flex-col gap-6">
              <h1 className="text-[2.6rem] leading-[1.02] sm:text-6xl lg:text-[4.25rem]">
                Korepetytor z wolnym terminem w tym tygodniu.
              </h1>
              <p className="text-muted-foreground max-w-lg text-lg leading-relaxed">
                Przeglądaj profile, opinie po prawdziwych lekcjach i kalendarze. Lekcję rezerwujesz w minutę.
              </p>

              <Form
                action="/szukaj"
                className="bg-card ring-foreground/[0.07] shadow-lift flex max-w-xl flex-col gap-1 rounded-3xl p-1.5 ring-1 sm:flex-row sm:items-center sm:rounded-full"
              >
                <label className="flex flex-1 items-center gap-2.5 px-4">
                  <Search className="text-muted-foreground size-5 shrink-0" aria-hidden />
                  <input
                    name="q"
                    placeholder="Czego chcesz się nauczyć?"
                    aria-label="Przedmiot albo temat"
                    className="placeholder:text-muted-foreground h-12 w-full min-w-0 bg-transparent text-base outline-none"
                  />
                </label>
                <span aria-hidden className="bg-border hidden h-7 w-px sm:block" />
                <select
                  name="miasto"
                  aria-label="Miasto"
                  defaultValue=""
                  className="text-foreground h-12 rounded-full bg-transparent px-4 text-sm font-medium outline-none sm:w-40"
                >
                  <option value="">Cała Polska</option>
                  {CITIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Button type="submit" size="lg" className="h-12">
                  Szukaj
                </Button>
              </Form>

              <ul className="flex flex-wrap items-center gap-2" aria-label="Popularne przedmioty">
                <li className="text-muted-foreground mr-1 text-sm">Popularne:</li>
                {subjects.slice(0, 5).map((s) => (
                  <li key={s.slug}>
                    <Link
                      href={`/szukaj?przedmiot=${s.slug}`}
                      className="border-border hover:border-foreground/25 hover:text-ink rounded-full border bg-transparent px-3 py-1 text-sm transition-colors"
                    >
                      {s.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <HeroMock />
          </div>
        </section>

        {/* Przedmioty */}
        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="przedmioty">
          <div className="mb-8 flex items-end justify-between gap-4">
            <h2 id="przedmioty" className="text-3xl sm:text-4xl">
              Czego się uczysz?
            </h2>
            <Link href="/szukaj" className="text-primary hidden items-center gap-1 text-sm font-semibold sm:inline-flex">
              Wszyscy korepetytorzy <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {subjects.slice(0, 8).map((s) => {
              const Icon = SUBJECT_ICONS[s.slug] ?? BookOpen;
              return (
                <li key={s.slug}>
                  <Link
                    href={`/szukaj?przedmiot=${s.slug}`}
                    className="group bg-card ring-foreground/[0.06] shadow-soft hover:shadow-lift flex h-full flex-col justify-between gap-8 rounded-2xl p-4 ring-1 transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 sm:p-5"
                  >
                    <span
                      aria-hidden
                      className="bg-secondary text-primary group-hover:bg-primary group-hover:text-primary-foreground flex size-11 items-center justify-center rounded-xl transition-colors"
                    >
                      <Icon className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-heading text-ink text-lg leading-tight font-medium">{s.name}</span>
                      <ArrowRight
                        className="text-muted-foreground group-hover:text-ink size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Jak to działa */}
        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="jak">
          <h2 id="jak" className="mb-10 max-w-xl text-3xl sm:text-4xl">
            Od szukania do lekcji w trzech krokach
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="border-border flex flex-col gap-4 border-t pt-6">
                <div className="flex items-center justify-between">
                  <span className="bg-secondary text-primary flex size-11 items-center justify-center rounded-2xl">
                    <step.icon className="size-5" aria-hidden />
                  </span>
                  <span className="font-heading text-muted-foreground/60 text-sm tabular-nums">0{i + 1}</span>
                </div>
                <h3 className="text-xl">{step.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Dla korepetytorów */}
        <section className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-[2rem] bg-[oklch(0.3_0.06_165)] px-6 py-12 text-white sm:px-12 sm:py-16">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-[radial-gradient(closest-side,oklch(0.6_0.13_160/0.45),transparent)]"
            />
            <div className="relative grid items-end gap-10 md:grid-cols-[1.3fr_1fr]">
              <div className="flex flex-col gap-4">
                <h2 className="text-3xl text-white sm:text-[2.75rem] sm:leading-[1.05]">Uczysz? Twój kalendarz zapełni się sam.</h2>
                <p className="max-w-md text-white/70">
                  {direct
                    ? "Profil z opiniami, rezerwacje w wolne godziny i przypomnienia dla uczniów. W wersji testowej bez żadnej prowizji."
                    : "Profil z opiniami, rezerwacje w wolne godziny i pewna wypłata. Płacimy Ci także za lekcje odwołane w ostatniej chwili."}
                </p>
                <Link
                  href="/rejestracja?rola=tutor"
                  className={cn(buttonVariants({ size: "lg" }), "bg-highlight text-ink hover:bg-highlight/90 mt-2 w-fit shadow-none")}
                >
                  Zacznij uczyć <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
              <ul className="flex flex-col gap-3 text-sm">
                {[
                  { icon: CalendarDays, text: "Uczniowie widzą tylko godziny, w które chcesz uczyć" },
                  { icon: MessageCircle, text: "Czat z uczniem i rodzicem w jednym miejscu" },
                  { icon: Star, text: "Opinie tylko od osób po lekcji" },
                ].map((f) => (
                  <li key={f.text} className="flex items-center gap-3 rounded-2xl bg-white/[0.07] px-4 py-3 ring-1 ring-white/10">
                    <f.icon className="text-highlight size-4 shrink-0" aria-hidden />
                    <span className="text-white/85">{f.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

const MOCK_DAYS = [
  { day: "pon", date: "8", slots: ["16:00", "17:30"] },
  { day: "wt", date: "9", slots: ["15:00"] },
  { day: "śr", date: "10", slots: ["16:30", "18:00"] },
  { day: "czw", date: "11", slots: ["17:00", "18:30"] },
];

/** Ilustracja produktu: kalendarz z wolnymi terminami (dekoracja, bez prawdziwych danych). */
function HeroMock() {
  return (
    <div aria-hidden className="relative ml-auto hidden w-full max-w-md select-none lg:block">
      <div className="bg-card ring-foreground/[0.07] shadow-lift rounded-[1.75rem] p-5 ring-1">
        <div className="mb-4 flex items-center justify-between">
          <p className="font-heading text-ink text-lg font-medium">Wolne terminy</p>
          <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-xs font-medium">60 min · online</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {MOCK_DAYS.map((d) => (
            <div key={d.day} className="flex flex-col items-center gap-2">
              <div className="flex flex-col items-center pb-1">
                <span className="text-muted-foreground text-xs">{d.day}</span>
                <span className="font-heading text-ink text-lg font-medium">{d.date}</span>
              </div>
              {d.slots.map((s) => {
                const active = d.day === "czw" && s === "17:00";
                return (
                  <span
                    key={s}
                    className={cn(
                      "w-full rounded-xl py-2 text-center text-sm font-medium tabular-nums",
                      active ? "bg-primary text-primary-foreground shadow-soft" : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    {s}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <div className="bg-muted/70 mt-5 flex items-center justify-between rounded-2xl px-4 py-3">
          <div className="flex flex-col">
            <span className="text-muted-foreground text-xs">Wybrany termin</span>
            <span className="text-ink text-sm font-semibold">czwartek, 17:00</span>
          </div>
          <span className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-semibold">Zarezerwuj</span>
        </div>
      </div>

      <div className="bg-card ring-foreground/[0.07] shadow-lift absolute -right-4 -bottom-8 flex items-center gap-3 rounded-2xl px-4 py-3 ring-1">
        <span className="bg-highlight text-ink flex size-8 items-center justify-center rounded-full">
          <Check className="size-4" strokeWidth={2.5} />
        </span>
        <div className="flex flex-col">
          <span className="text-ink text-sm font-semibold">Lekcja potwierdzona</span>
          <span className="text-muted-foreground text-xs">Przypomnimy dzień wcześniej</span>
        </div>
      </div>
    </div>
  );
}
