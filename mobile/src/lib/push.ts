import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Alert, Platform } from 'react-native';

import './local-storage';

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

const ASKED_KEY = 'korki.pushAsked';

export type PushStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

/** Stan zgody na powiadomienia w telefonie (do ekranu ustawień). */
export async function pushStatus(): Promise<PushStatus> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

/** Najpierw nasze wyjaśnienie, potem systemowe pytanie (wtedy więcej osób się zgadza, a odmowa nie jest ostateczna). */
function softAsk(): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      'Włączyć powiadomienia?',
      'Damy znać o nowej wiadomości, rezerwacji, zmianie terminu i przypomnimy o lekcji. Możesz je potem wyłączyć w Konto → Powiadomienia.',
      [
        { text: 'Nie teraz', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Włącz', onPress: () => resolve(true) },
      ],
    ),
  );
}

/**
 * Zgoda na powiadomienia i zgłoszenie tokenu Expo do serwera (po zalogowaniu).
 * Pierwszy raz pytamy sami (raz na telefonie); fromSettings: przycisk „Włącz” w ustawieniach, bez naszego pytania.
 * Na symulatorze i w Expo Go na Androidzie push nie działa — wtedy po cichu pomijamy.
 */
export async function registerForPush({ fromSettings = false } = {}): Promise<PushStatus> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Lekcje i wiadomości', importance: AndroidImportance.HIGH });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status === 'undetermined') {
      const asked = (() => {
        try {
          return globalThis.localStorage?.getItem(ASKED_KEY) === '1';
        } catch {
          return false;
        }
      })();
      if (!fromSettings && asked) return 'undetermined';
      if (!fromSettings) {
        try {
          globalThis.localStorage?.setItem(ASKED_KEY, '1');
        } catch {
          // bez pamięci zapytamy przy następnym uruchomieniu
        }
        if (!(await softAsk())) return 'undetermined';
      }
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') return status === 'denied' ? 'denied' : 'undetermined';

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await apiPost('/api/v1/push-tokens', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    registeredToken = token;
    return 'granted';
  } catch (e) {
    console.warn('push', e);
    return 'unavailable';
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
