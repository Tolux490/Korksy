import type { SubjectItem, TutorCard } from '@korki/api-types';

/** Odpowiedź GET /api/v1/tutors (wyszukiwarka i polecani na ekranie głównym). */
export interface SearchResponse {
  total: number;
  subjects: SubjectItem[];
  cities: { slug: string; name: string }[];
  levels: { value: string; label: string }[];
  sorts: { value: string; label: string }[];
  tutors: TutorCard[];
}
