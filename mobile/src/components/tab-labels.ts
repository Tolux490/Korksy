import type { ApiRole } from '@korki/api-types';

/** Nazwy i widoczność zakładek wg roli (wspólne dla telefonu i podglądu w przeglądarce). */
export const tabLabels = (role: ApiRole) => ({
  index: role === 'tutor' ? 'Dziś' : 'Lekcje',
  szukaj: 'Szukaj',
  wiadomosci: 'Wiadomości',
  konto: 'Konto',
});

/** Wyszukiwarka i rezerwacje tylko dla płacących; czat bez konta dziecka i admina. */
export const tabVisible = (role: ApiRole) => ({
  szukaj: role === 'parent' || role === 'adult_student',
  wiadomosci: role === 'parent' || role === 'adult_student' || role === 'tutor',
});
