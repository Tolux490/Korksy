import { useColorScheme } from 'react-native';

/** Kolory jak na stronie (shadcn, neutralne + zieleń dostępności). */
export const Colors = {
  light: {
    text: '#0A0A0A',
    textMuted: '#71717A',
    background: '#FFFFFF',
    card: '#FFFFFF',
    muted: '#F4F4F5',
    border: '#E4E4E7',
    primary: '#18181B',
    primaryText: '#FAFAFA',
    primarySoft: 'rgba(24,24,27,0.08)',
    available: 'rgba(16,185,129,0.12)',
    availableText: '#065F46',
    destructive: '#DC2626',
    destructiveSoft: 'rgba(220,38,38,0.1)',
    now: '#EF4444',
  },
  dark: {
    text: '#FAFAFA',
    textMuted: '#A1A1AA',
    background: '#0A0A0A',
    card: '#111113',
    muted: '#27272A',
    border: '#27272A',
    primary: '#FAFAFA',
    primaryText: '#18181B',
    primarySoft: 'rgba(250,250,250,0.12)',
    available: 'rgba(16,185,129,0.16)',
    availableText: '#6EE7B7',
    destructive: '#F87171',
    destructiveSoft: 'rgba(248,113,113,0.14)',
    now: '#EF4444',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export function useColors(): Palette {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const Radius = { sm: 8, md: 12, lg: 16, full: 999 } as const;
