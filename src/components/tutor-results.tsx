import { Pagination } from "@/components/pagination";
import { TutorCard } from "@/components/tutor-card";
import type { SearchResultWithSlot } from "@/lib/tutors";
import { plural } from "@/lib/plural";

/** Lista wyników wspólna dla /szukaj i stron SEO. */
export function TutorResults({
  results,
  total,
  page,
  pageSize,
  hrefFor,
  emptyHint,
}: {
  results: SearchResultWithSlot[];
  total: number;
  page: number;
  pageSize: number;
  hrefFor: (page: number) => string;
  emptyHint?: React.ReactNode;
}) {
  if (results.length === 0) {
    return (
      <div className="bg-card rounded-3xl border border-dashed p-10 text-center">
        <p className="font-medium">Brak korepetytorów dla tych filtrów</p>
        <p className="text-muted-foreground mt-1 text-sm">{emptyHint ?? "Zmień filtry, na przykład cenę albo dni."}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {results.map((tutor) => (
          <li key={tutor.id}>
            <TutorCard tutor={tutor} />
          </li>
        ))}
      </ul>
      <Pagination page={page} pageCount={Math.ceil(total / pageSize)} hrefFor={hrefFor} />
    </div>
  );
}

/**
 * "1 korepetytor", "3 korepetytorów", "22 korepetytorów" — rzeczownik męskoosobowy
 * po liczebniku (poza 1) stoi w dopełniaczu liczby mnogiej.
 */
export function tutorsCount(n: number): string {
  return `${n} ${plural(n, "korepetytor", "korepetytorzy", "korepetytorów")}`;
}
