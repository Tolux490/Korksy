import type { ApiRole } from '@korki/api-types';

/** Nazwy zakładek wg roli (wspólne dla telefonu i podglądu w przeglądarce). */
export const tabLabels = (role: ApiRole) => ({
  index: role === 'tutor' ? 'Dziś' : 'Lekcje',
  wiadomosci: 'Wiadomości',
  konto: 'Konto',
});
