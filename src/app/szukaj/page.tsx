import type { Metadata } from "next";
import { PublicHeader } from "@/components/public-header";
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
      <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 md:grid-cols-[240px_1fr] md:gap-8">
        <aside aria-label="Filtry">
          <SearchFiltersForm filters={filters} subjects={subjects} activeCount={activeFilterCount(filters)} today={todayInWarsaw()} />
        </aside>
        <section className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-lg font-semibold">{tutorsCount(total)}</h1>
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
    </>
  );
}
