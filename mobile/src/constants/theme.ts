import { useScheme } from '@/lib/theme-mode';

/** Kolory jak na stronie (shadcn, neutralne) plus zielony akcent marki i miękkie kolory przedmiotów. */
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
    accent: '#059669',
    accentText: '#FFFFFF',
    accentSoft: 'rgba(5,150,105,0.12)',
    accentInk: '#047857',
    star: '#F59E0B',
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
    card: '#141416',
    muted: '#27272A',
    border: '#27272A',
    primary: '#FAFAFA',
    primaryText: '#18181B',
    primarySoft: 'rgba(250,250,250,0.12)',
    accent: '#34D399',
    accentText: '#04281C',
    accentSoft: 'rgba(52,211,153,0.16)',
    accentInk: '#6EE7B7',
    star: '#FBBF24',
    available: 'rgba(16,185,129,0.16)',
    availableText: '#6EE7B7',
    destructive: '#F87171',
    destructiveSoft: 'rgba(248,113,113,0.14)',
    now: '#EF4444',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export function useColors(): Palette {
  return Colors[useScheme()];
}

/** Miękkie kolory (tło + napis) dla kafelków przedmiotów i awatarów bez zdjęcia. */
const HUES = {
  light: [
    { bg: '#DBEAFE', fg: '#1D4ED8' },
    { bg: '#EDE9FE', fg: '#6D28D9' },
    { bg: '#FEF3C7', fg: '#B45309' },
    { bg: '#DCFCE7', fg: '#15803D' },
    { bg: '#FFE4E6', fg: '#BE123C' },
    { bg: '#CCFBF1', fg: '#0F766E' },
    { bg: '#FFEDD5', fg: '#C2410C' },
    { bg: '#E0F2FE', fg: '#0369A1' },
  ],
  dark: [
    { bg: '#172554', fg: '#93C5FD' },
    { bg: '#2E1065', fg: '#C4B5FD' },
    { bg: '#422006', fg: '#FCD34D' },
    { bg: '#052E16', fg: '#86EFAC' },
    { bg: '#4C0519', fg: '#FDA4AF' },
    { bg: '#042F2E', fg: '#5EEAD4' },
    { bg: '#431407', fg: '#FDBA74' },
    { bg: '#082F49', fg: '#7DD3FC' },
  ],
} as const;

export function useHue(index: number): { bg: string; fg: string } {
  const list = HUES[useScheme()];
  return list[((index % list.length) + list.length) % list.length];
}

/** Stały numer koloru dla tekstu (np. imienia), żeby ta sama osoba zawsze miała ten sam kolor. */
export function hueOf(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const Radius = { sm: 8, md: 12, lg: 16, xl: 20, full: 999 } as const;
