import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { pathFromNotification } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider>
        <RootNavigator />
      </SessionProvider>
    </ThemeProvider>
  );
}

/**
 * Niezalogowany widzi tylko logowanie; konto z Google / Apple bez roli — dokończenie rejestracji;
 * zalogowany — aplikację (zakładki wg roli).
 */
function RootNavigator() {
  const { loading, user } = useSession();
  const ready = !!user && !user.signupIncomplete;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // stuknięcie w powiadomienie: lekcja albo rozmowa (także gdy otworzyło aplikację)
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const path = pathFromNotification(response);
      if (!path) return;
      router.push(path as never);
      Notifications.clearLastNotificationResponse();
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready]);

  if (loading) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!!user && user.signupIncomplete}>
        <Stack.Screen name="witaj" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" />
        <Stack.Screen name="rejestracja" />
      </Stack.Protected>
    </Stack>
  );
}
