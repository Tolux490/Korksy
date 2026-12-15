import type { Metadata } from "next";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { TutorResults, tutorsCount } from "@/components/tutor-results";
import { todayInWarsaw } from "@/lib/availability";
import { referencePoint } from "@/lib/geo";
import { activeFilterCount, PAGE_SIZE, parseSearchParams, searchHref } from "@/lib/search-params";
import { getSubjects, searchTutors } from "@/lib/tutors";
import { SearchFiltersForm } from "./search-filters";
import { SortSelect } from "./sort-select";

export const metadata: Metadata = {
  title: "Szukaj korepetytora",
  // wyniki z dowolnymi filtrami nie są osobnymi stronami dla Google — od tego są strony /korepetycje/…
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }: PageProps<"/szukaj">) {
  const filters = parseSearchParams(await searchParams);
  const [subjects, { results, total }] = await Promise.all([getSubjects(), searchTutors(filters)]);
  const page = filters.strona ?? 1;
  const hasCenter = !!(filters.promien && referencePoint(filters.miasto, filters.dzielnica));

  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-8 pb-16 sm:px-6 md:pt-12">
        <section aria-label="Filtry" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl sm:text-4xl">Znajdź korepetytora</h1>
            <p className="text-muted-foreground">Wolne terminy, opinie po prawdziwych lekcjach i rezerwacja w minutę.</p>
          </div>
          <SearchFiltersForm filters={filters} subjects={subjects} activeCount={activeFilterCount(filters)} today={todayInWarsaw()} />
        </section>
        <section className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center justify-between gap-3 border-b pb-4">
            <p className="text-sm">
              <span className="font-heading text-ink text-xl font-medium tracking-tight">{tutorsCount(total)}</span>
            </p>
            <SortSelect filters={filters} hasCenter={hasCenter} />
          </div>
          <TutorResults
            results={results}
            total={total}
            page={page}
            pageSize={PAGE_SIZE}
            hrefFor={(p) => searchHref(filters, { strona: p === 1 ? undefined : p })}
          />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
