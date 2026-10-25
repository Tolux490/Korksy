import type { InterestsData, SubjectItem } from '@korki/api-types';

import { useApi } from '@/lib/api';
import type { SearchResponse } from '@/lib/search';

/**
 * Przedmioty, które interesują rodzica / ucznia 18+ (wybór przy rejestracji, zmiana w Konto → Twoje przedmioty).
 * subjects: wszystkie od najpopularniejszych. Gdy serwer nie zna jeszcze tej funkcji, lista przedmiotów z wyszukiwarki i brak wyboru.
 */
export function useInterests(enabled: boolean) {
  const { data, error, reload } = useApi<InterestsData>(enabled ? '/api/v1/me/interests' : null);
  const { data: fallback } = useApi<SearchResponse>(enabled && error && !data ? '/api/v1/tutors' : null);
  return {
    subjects: data?.subjects ?? fallback?.subjects ?? [],
    selected: data?.selected ?? [],
    loaded: !!data || !!fallback,
    reload,
  };
}

/** Najpierw wybrane przez użytkownika, potem reszta (lista z serwera jest już od najpopularniejszych). */
export function interestsFirst(subjects: SubjectItem[], selected: string[]): SubjectItem[] {
  const picked = subjects.filter((s) => selected.includes(s.slug));
  return [...picked, ...subjects.filter((s) => !selected.includes(s.slug))];
}
