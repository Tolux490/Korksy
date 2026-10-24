import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { setMonitoringUser, withMonitoring } from '@/lib/monitoring';
import { pathFromNotification } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { ThemeModeProvider, useScheme } from '@/lib/theme-mode';

SplashScreen.preventAutoHideAsync();

function RootLayout() {
  return (
    <ThemeModeProvider>
      <NavigationTheme>
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
      </NavigationTheme>
    </ThemeModeProvider>
  );
}

export default withMonitoring(RootLayout);

function NavigationTheme({ children }: { children: ReactNode }) {
  const scheme = useScheme();
  return <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>{children}</ThemeProvider>;
}

/**
 * Niezalogowany widzi tylko logowanie; konto z Google / Apple bez roli — dokończenie rejestracji;
 * zalogowany — aplikację (zakładki wg roli).
 */
function RootNavigator() {
  const { loading, user } = useSession();
  const ready = !!user && !user.signupIncomplete;

  useEffect(() => {
    setMonitoringUser(user ? { id: user.id, role: user.role } : null);
  }, [user]);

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
