import type * as SentryType from '@sentry/react-native';

/**
 * Zgłaszanie błędów i awarii aplikacji (Sentry). Włącza się dopiero z EXPO_PUBLIC_SENTRY_DSN w .env / EAS;
 * bez niego (i w trybie deweloperskim, np. w Expo Go) moduł Sentry nawet się nie ładuje.
 * Nie wysyłamy danych osobowych: tylko id konta i rola.
 */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
export const monitoringEnabled = !!dsn && !__DEV__;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Sentry: typeof SentryType | null = monitoringEnabled ? require('@sentry/react-native') : null;

Sentry?.init({
  dsn,
  sendDefaultPii: false,
  tracesSampleRate: 0.1,
  environment: process.env.EXPO_PUBLIC_API_URL?.includes('vercel.app') ? 'production' : 'development',
});

export function setMonitoringUser(user: { id: string; role: string } | null) {
  if (!Sentry) return;
  Sentry.setUser(user ? { id: user.id } : null);
  Sentry.setTag('role', user?.role ?? 'none');
}

/** Opakowanie głównego komponentu (łapie błędy renderowania i awarie). */
export const withMonitoring = (component: React.ComponentType<Record<string, unknown>>) => (Sentry ? Sentry.wrap(component) : component);
