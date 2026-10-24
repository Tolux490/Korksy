import './local-storage';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, AppState, Platform, useColorScheme } from 'react-native';

import { isNight, nextSunChange } from './sun';

/** system: jak w telefonie; sun: ciemny od zachodu do wschodu słońca. */
export type ThemeMode = 'system' | 'light' | 'dark' | 'sun';
export type Scheme = 'light' | 'dark';

export const THEME_LABELS: Record<ThemeMode, string> = {
  system: 'Jak w telefonie',
  light: 'Jasny',
  dark: 'Ciemny',
  sun: 'Według pory dnia',
};

const KEY = 'korki.themeMode';
const MODES: ThemeMode[] = ['system', 'light', 'dark', 'sun'];
const MAX_TIMER = 60 * 60_000;

interface ThemeModeValue {
  mode: ThemeMode;
  scheme: Scheme;
  setMode: (mode: ThemeMode) => void;
}

const ThemeModeContext = createContext<ThemeModeValue | null>(null);

function readMode(): ThemeMode {
  try {
    const saved = globalThis.localStorage?.getItem(KEY);
    if (saved && (MODES as string[]).includes(saved)) return saved as ThemeMode;
  } catch {
    // brak pamięci: zostaje ustawienie telefonu
  }
  return 'system';
}

const fixedScheme = (mode: ThemeMode): Scheme | null =>
  mode === 'light' || mode === 'dark' ? mode : mode === 'sun' ? (isNight(new Date()) ? 'dark' : 'light') : null;

/** Natywne elementy (pasek zakładek, klawiatura, alerty, pasek stanu) idą za motywem aplikacji. */
function applyNative(mode: ThemeMode) {
  if (Platform.OS === 'web') return;
  Appearance.setColorScheme(fixedScheme(mode) ?? 'unspecified');
}

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    const initial = readMode();
    applyNative(initial);
    return initial;
  });
  const [tick, setTick] = useState(0);
  const system = useColorScheme();

  const setMode = useCallback((next: ThemeMode) => {
    applyNative(next);
    setModeState(next);
    try {
      globalThis.localStorage?.setItem(KEY, next);
    } catch {
      // nie zapisze się na następne uruchomienie, ale działa teraz
    }
  }, []);

  // pora dnia: przełączenie o wschodzie / zachodzie i po powrocie do aplikacji
  useEffect(() => {
    if (mode !== 'sun') return;
    applyNative(mode);
    const delay = Math.min(nextSunChange(new Date()).getTime() - Date.now() + 1000, MAX_TIMER);
    const timer = setTimeout(() => setTick((t) => t + 1), delay);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && setTick((t) => t + 1));
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [mode, tick]);

  const scheme: Scheme = fixedScheme(mode) ?? (system === 'dark' ? 'dark' : 'light');
  const value = useMemo(() => ({ mode, scheme, setMode }), [mode, scheme, setMode]);
  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeValue {
  const value = useContext(ThemeModeContext);
  if (!value) throw new Error('useThemeMode poza ThemeModeProvider');
  return value;
}

/** Aktualny motyw; poza providerem (nie powinno się zdarzyć) ustawienie telefonu. */
export function useScheme(): Scheme {
  const system = useColorScheme();
  return useContext(ThemeModeContext)?.scheme ?? (system === 'dark' ? 'dark' : 'light');
}
