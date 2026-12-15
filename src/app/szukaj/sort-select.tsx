"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { type SearchFilters, SORTS, searchHref } from "@/lib/search-params";

export function SortSelect({ filters, hasCenter }: { filters: SearchFilters; hasCenter: boolean }) {
  const router = useRouter();
  return (
    <NativeSelect
      aria-label="Sortowanie"
      className="h-10 w-auto rounded-full pr-8 text-sm font-medium"
      value={filters.sort ?? "trafnosc"}
      onChange={(e) => router.push(searchHref(filters, { sort: e.target.value, strona: undefined }))}
    >
      {SORTS.filter((s) => s.value !== "odleglosc" || hasCenter).map((s) => (
        <option key={s.value} value={s.value}>
          {s.label}
        </option>
      ))}
    </NativeSelect>
  );
}
