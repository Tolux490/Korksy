import * as WebBrowser from 'expo-web-browser';

import { AppText, Button, Centered } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Ekran rodzica / ucznia: w budowie (kolejny etap). Do tego czasu odsyła do strony. */
export function StudentHome() {
  const { user } = useSession();
  const admin = user?.role === 'admin';
  return (
    <Centered>
      <AppText variant="title">{admin ? 'Panel admina' : 'Twoje lekcje'}</AppText>
      <AppText variant="muted" style={{ textAlign: 'center' }}>
        {admin
          ? 'Panel admina działa w przeglądarce.'
          : 'Ten ekran budujemy w kolejnym etapie. Do tego czasu lekcje, rezerwacje i płatności są na stronie.'}
      </AppText>
      <Button title="Otwórz na stronie" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}${admin ? '/admin' : '/panel'}`)} />
    </Centered>
  );
}
