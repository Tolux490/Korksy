import { Linking } from 'react-native';

import { AppText, Button, Card, Loading, Screen } from '@/components/ui';
import { apiPost, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Lekcje w kalendarzu Google / Apple (prywatny link, odświeża się sam). */
export default function CalendarScreen() {
  const { user } = useSession();
  const { data, setData } = useApi<{ url: string | null }>('/api/v1/me/calendar');
  if (!data) return <Loading />;
  const url = data.url;

  return (
    <Screen>
      <Card>
        <AppText variant="heading">{user?.role === 'tutor' ? 'Twoje lekcje w kalendarzu' : 'Lekcje w Twoim kalendarzu'}</AppText>
        <AppText variant="muted">Nowe rezerwacje, zmiany terminów i odwołania pojawią się same w kalendarzu telefonu.</AppText>
        {url ? (
          <>
            <Button title="Dodaj do kalendarza Apple" onPress={() => Linking.openURL(url.replace(/^https?:\/\//, 'webcal://'))} />
            <Button
              variant="outline"
              title="Dodaj do Google Calendar"
              onPress={() =>
                Linking.openURL(`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(url.replace(/^https?:\/\//, 'webcal://'))}`)
              }
            />
            <Button
              size="sm"
              variant="ghost"
              title="Wygeneruj nowy link (stary przestanie działać)"
              onPress={async () => setData(await apiPost<{ url: string }>('/api/v1/me/calendar'))}
            />
          </>
        ) : (
          <AppText variant="muted">Kalendarz nie jest dostępny dla tego konta.</AppText>
        )}
      </Card>
    </Screen>
  );
}
