import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { apiPost } from './api';

/** Adres w aplikacji, na który Stripe wraca po płatności (korksy://platnosc, w Expo Go exp://…/--/platnosc). */
export const checkoutReturnUrl = () => Linking.createURL('platnosc');

export type CheckoutOutcome =
  | { status: 'confirmed'; lessonId: string | null }
  | { status: 'pending'; lessonId: string | null }
  | { status: 'conflict'; lessonId: string | null }
  | { status: 'cancelled' };

/**
 * Płatność Stripe w okienku nad aplikacją. Po zapłacie serwer potwierdza płatność i przekierowuje z powrotem,
 * a okienko zamyka się samo. Zamknięte bez płacenia: termin wraca od razu (bookingId: zwolnienie blokady).
 */
export async function payInApp(checkoutUrl: string, bookingId: string | null): Promise<CheckoutOutcome> {
  // ephemeral: bez pytania iOS „chce użyć stripe.com do zalogowania”
  const result = await WebBrowser.openAuthSessionAsync(checkoutUrl, checkoutReturnUrl(), { preferEphemeralSession: true });
  if (result.type === 'success') {
    const { queryParams } = Linking.parse(result.url);
    const status = typeof queryParams?.status === 'string' ? queryParams.status : 'pending';
    const lessonId = typeof queryParams?.lesson === 'string' ? queryParams.lesson : null;
    if (status === 'confirmed' || status === 'conflict' || status === 'pending') return { status, lessonId };
    if (status === 'failed') return { status: 'pending', lessonId };
  }
  if (!bookingId) return { status: 'cancelled' };
  // zamknięte okno: zwalniamy termin, chyba że Stripe zdążył przyjąć płatność
  const abandon = await apiPost<{ result: string }>(`/api/v1/bookings/${bookingId}/abandon`).catch(() => null);
  return abandon?.result === 'paid' ? { status: 'pending', lessonId: null } : { status: 'cancelled' };
}
