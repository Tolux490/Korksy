import * as Notifications from 'expo-notifications';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { apiGet } from './api';

/**
 * Liczniki nieprzeczytanych (rozmowy, powiadomienia) do kropek na zakładkach i liczby na ikonie aplikacji.
 * Odświeżane: po starcie, co minutę przy otwartej aplikacji, po powrocie do niej i gdy przyjdzie push.
 */
export interface Badges {
  messages: number;
  notifications: number;
}

const REFRESH_MS = 60_000;
const BadgesContext = createContext<{ badges: Badges; refresh: () => void }>({ badges: { messages: 0, notifications: 0 }, refresh: () => {} });

export function BadgesProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [badges, setBadges] = useState<Badges>({ messages: 0, notifications: 0 });

  const refresh = useCallback(() => {
    if (!enabled) return;
    apiGet<Badges>('/api/v1/me/badges')
      .then((next) => {
        setBadges(next);
        if (Platform.OS !== 'web') void Notifications.setBadgeCountAsync(next.messages + next.notifications).catch(() => {});
      })
      .catch(() => {});
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const app = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    const push = Platform.OS === 'web' ? null : Notifications.addNotificationReceivedListener(() => refresh());
    return () => {
      clearInterval(timer);
      app.remove();
      push?.remove();
    };
  }, [enabled, refresh]);

  const value = useMemo(() => ({ badges, refresh }), [badges, refresh]);
  return <BadgesContext.Provider value={value}>{children}</BadgesContext.Provider>;
}

export const useBadges = () => useContext(BadgesContext);
