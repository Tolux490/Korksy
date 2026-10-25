import type { IconName } from '@/components/icon';

/** Wygląd przedmiotów w aplikacji: ikona, kolor kafelka i krótki opis pod nazwą (jak kategorie w Fiverr). */
export interface SubjectLook {
  icon: IconName;
  hue: number;
  blurb: string;
}

const LOOKS: Record<string, SubjectLook> = {
  matematyka: { icon: { ios: 'function', md: 'functions' }, hue: 0, blurb: 'Egzamin ósmoklasisty, matura, studia' },
  fizyka: { icon: { ios: 'atom', md: 'bolt' }, hue: 1, blurb: 'Mechanika, elektryczność, matura' },
  chemia: { icon: { ios: 'flask', md: 'science' }, hue: 5, blurb: 'Reakcje, stechiometria, matura' },
  biologia: { icon: { ios: 'leaf', md: 'eco' }, hue: 3, blurb: 'Genetyka, anatomia, matura' },
  polski: { icon: { ios: 'book', md: 'menu_book' }, hue: 4, blurb: 'Lektury, wypracowania, matura' },
  angielski: { icon: { ios: 'character.bubble', md: 'translate' }, hue: 7, blurb: 'Konwersacje, egzaminy, certyfikaty' },
  niemiecki: { icon: { ios: 'text.bubble', md: 'forum' }, hue: 2, blurb: 'Od podstaw, matura, Goethe' },
  hiszpanski: { icon: { ios: 'quote.bubble', md: 'chat' }, hue: 6, blurb: 'Od podstaw, konwersacje, DELE' },
  informatyka: { icon: { ios: 'laptopcomputer', md: 'computer' }, hue: 1, blurb: 'Programowanie, algorytmy, matura' },
  historia: { icon: { ios: 'building.columns', md: 'account_balance' }, hue: 2, blurb: 'Daty, źródła, matura' },
  geografia: { icon: { ios: 'globe.europe.africa', md: 'public' }, hue: 5, blurb: 'Mapy, przyroda, matura' },
};

const BY_NAME: Record<string, string> = {
  matematyka: 'matematyka',
  fizyka: 'fizyka',
  chemia: 'chemia',
  biologia: 'biologia',
  'język polski': 'polski',
  'język angielski': 'angielski',
  'język niemiecki': 'niemiecki',
  'język hiszpański': 'hiszpanski',
  informatyka: 'informatyka',
  historia: 'historia',
  geografia: 'geografia',
};

const FALLBACK: SubjectLook = { icon: { ios: 'graduationcap', md: 'school' }, hue: 0, blurb: 'Szkoła podstawowa, liceum, studia' };

/** Po slugu ("matematyka") albo nazwie ("Język angielski"). */
export function subjectLook(slugOrName: string): SubjectLook {
  const key = slugOrName.toLowerCase();
  return LOOKS[key] ?? LOOKS[BY_NAME[key] ?? ''] ?? FALLBACK;
}
