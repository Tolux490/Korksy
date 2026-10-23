import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicHeader } from "@/components/public-header";
import { TutorResults, tutorsCount } from "@/components/tutor-results";
import { buttonVariants } from "@/components/ui/button";
import { type City, findCity, findDistrict, type Place } from "@/lib/geo";
import { PAGE_SIZE, parseSearchParams, searchHref } from "@/lib/search-params";
import { getSubjects, searchTutors } from "@/lib/tutors";

type Props = PageProps<"/korepetycje/[przedmiot]/[miasto]/[[...dzielnica]]">;

async function resolve(params: Props["params"]) {
  const { przedmiot, miasto, dzielnica } = await params;
  if (dzielnica && dzielnica.length > 1) return null;
  const subject = (await getSubjects()).find((s) => s.slug === przedmiot);
  const city = findCity(miasto);
  const district = dzielnica?.[0] ? findDistrict(city, dzielnica[0]) : undefined;
  if (!subject || !city || (dzielnica?.[0] && !district)) return null;
  return { subject, city, district };
}

function heading(subjectGenitive: string, city: City, district?: Place) {
  return `Korepetycje z ${subjectGenitive} ${city.locative}${district ? `, ${district.name}` : ""}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const resolved = await resolve(params);
  if (!resolved) return { title: "Nie znaleziono" };
  const { subject, city, district } = resolved;
  const path = `/korepetycje/${subject.slug}/${city.slug}${district ? `/${district.slug}` : ""}`;
  return {
    title: heading(subject.name_genitive, city, district),
    description: `Sprawdzeni korepetytorzy: ${subject.name.toLowerCase()} ${city.locative}${district ? ` (${district.name})` : ""}. Opinie po opłaconych lekcjach, rezerwacja i płatność BLIK online.`,
    alternates: { canonical: path },
  };
}

/** Strony SEO bez logowania (SPEC.md "Wyszukiwarka", pkt 4). */
export default async function SeoListingPage({ params, searchParams }: Props) {
  const resolved = await resolve(params);
  if (!resolved) notFound();
  const { subject, city, district } = resolved;
  const page = parseSearchParams(await searchParams).strona ?? 1;

  const filters = parseSearchParams({ przedmiot: subject.slug, miasto: city.slug, dzielnica: district?.slug });
  const [{ results, total }, subjects] = await Promise.all([
    searchTutors({ ...filters, strona: page }),
    getSubjects(),
  ]);
  const basePath = `/korepetycje/${subject.slug}/${city.slug}${district ? `/${district.slug}` : ""}`;

  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <nav className="text-muted-foreground text-xs" aria-label="Okruszki">
          <Link href="/szukaj" className="hover:underline">
            Korepetycje
          </Link>
          {" / "}
          <Link href={`/korepetycje/${subject.slug}/${city.slug}`} className="hover:underline">
            {subject.name}, {city.name}
          </Link>
          {district && ` / ${district.name}`}
        </nav>

        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">{heading(subject.name_genitive, city, district)}</h1>
          <p className="text-muted-foreground text-sm">
            {tutorsCount(total)} · opinie tylko po opłaconych lekcjach · płatność BLIK, Przelewy24 lub kartą
          </p>
          <Link href={searchHref(filters)} className={buttonVariants({ variant: "outline", size: "sm", className: "self-start" })}>
            Więcej filtrów: cena, dni, poziom
          </Link>
        </div>

        <TutorResults
          results={results}
          total={total}
          page={page}
          pageSize={PAGE_SIZE}
          hrefFor={(p) => (p === 1 ? basePath : `${basePath}?strona=${p}`)}
          emptyHint={
            district ? (
              <Link href={`/korepetycje/${subject.slug}/${city.slug}`} className="underline">
                Zobacz całe miasto: {city.name}
              </Link>
            ) : (
              "Spróbuj lekcji online. Korepetytor może być z innego miasta."
            )
          }
        />

        {city.districts.length > 0 && (
          <LinkList
            title={`${subject.name} w dzielnicach`}
            links={city.districts.map((d) => ({
              href: `/korepetycje/${subject.slug}/${city.slug}/${d.slug}`,
              label: d.name,
              current: d.slug === district?.slug,
            }))}
          />
        )}
        <LinkList
          title={`Inne przedmioty ${city.locative}`}
          links={subjects
            .filter((s) => s.slug !== subject.slug)
            .map((s) => ({ href: `/korepetycje/${s.slug}/${city.slug}`, label: s.name }))}
        />
      </main>
    </>
  );
}

function LinkList({ title, links }: { title: string; links: { href: string; label: string; current?: boolean }[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium">{title}</h2>
      <ul className="flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={l.current ? "page" : undefined}
              className="bg-muted hover:bg-muted/70 aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground rounded-full px-3 py-1 text-xs"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
