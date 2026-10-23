import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { apiDelete, apiPost } from './api';

// powiadomienie przy otwartej aplikacji: baner i lista, bez dźwięku
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let registeredToken: string | null = null;

/**
 * Zgoda na powiadomienia i zgłoszenie tokenu Expo do serwera (po zalogowaniu).
 * Na symulatorze i w Expo Go na Androidzie push nie działa — wtedy po cichu pomijamy.
 */
export async function registerForPush(): Promise<void> {
  try {
    if (!Device.isDevice) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Lekcje i wiadomości', importance: AndroidImportance.HIGH });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await apiPost('/api/v1/push-tokens', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    registeredToken = token;
  } catch (e) {
    console.warn('push', e);
  }
}

/** Przy wylogowaniu: ten telefon przestaje dostawać powiadomienia tego konta. */
export async function unregisterPush(): Promise<void> {
  if (!registeredToken) return;
  await apiDelete('/api/v1/push-tokens', { token: registeredToken }).catch(() => undefined);
  registeredToken = null;
}

/** Ścieżka w aplikacji z powiadomienia (serwer wysyła data.path, np. /lekcja/<id>). */
export function pathFromNotification(response: Notifications.NotificationResponse | null): string | null {
  const path = response?.notification.request.content.data?.path;
  return typeof path === 'string' && path.startsWith('/') ? path : null;
}
