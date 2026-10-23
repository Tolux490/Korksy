import * as WebBrowser from 'expo-web-browser';

import { AppText, Button, Centered } from '@/components/ui';
import { API_URL } from '@/lib/api';

/** Czat w aplikacji to kolejny etap (z powiadomieniami push). */
export default function MessagesScreen() {
  return (
    <Centered>
      <AppText variant="title">Wiadomości</AppText>
      <AppText variant="muted" style={{ textAlign: 'center' }}>
        Czat w aplikacji, z powiadomieniami, pojawi się w kolejnej wersji. Na razie wiadomości są na stronie.
      </AppText>
      <Button title="Otwórz wiadomości" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/wiadomosci`)} />
    </Centered>
  );
}
