import { Stack } from 'expo-router';

import { useColors } from '@/constants/theme';

/** Zakładki na dole, a szczegóły (lekcja, rozmowa, profil, rezerwacja, ustawienia) otwierają się nad nimi. */
export default function AppStack() {
  const c = useColors();
  return (
    <Stack
      screenOptions={{
        headerBackTitle: 'Wróć',
        headerTintColor: c.text,
        headerStyle: { backgroundColor: c.background },
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="lekcja/[id]" options={{ title: 'Lekcja' }} />
      <Stack.Screen name="notatka/[id]" options={{ title: 'Notatka z lekcji', presentation: 'modal' }} />
      <Stack.Screen name="rozmowa/[id]" options={{ title: 'Rozmowa' }} />
      <Stack.Screen name="korepetytor/[slug]" options={{ title: 'Korepetytor' }} />
      <Stack.Screen name="rezerwuj/[slug]" options={{ title: 'Rezerwacja' }} />
      <Stack.Screen name="dzieci" options={{ title: 'Dzieci' }} />
      <Stack.Screen name="platnosci" options={{ title: 'Płatności i saldo' }} />
      <Stack.Screen name="tydzien" options={{ title: 'Tydzień' }} />
      <Stack.Screen name="zarobki" options={{ title: 'Zarobki' }} />
      <Stack.Screen name="uczniowie" options={{ title: 'Uczniowie' }} />
      <Stack.Screen name="uczen/[id]" options={{ title: 'Uczeń' }} />
      <Stack.Screen name="grafik" options={{ title: 'Grafik i urlopy' }} />
      <Stack.Screen name="profil" options={{ title: 'Twój profil' }} />
      <Stack.Screen name="cennik" options={{ title: 'Przedmioty i ceny' }} />
      <Stack.Screen name="dane" options={{ title: 'Dane i hasło' }} />
      <Stack.Screen name="wyglad" options={{ title: 'Wygląd' }} />
      <Stack.Screen name="kalendarz" options={{ title: 'Kalendarz w telefonie' }} />
      <Stack.Screen name="prywatnosc" options={{ title: 'Twoje dane i konto' }} />
      <Stack.Screen name="ulubieni" options={{ title: 'Ulubieni' }} />
      <Stack.Screen name="powiadomienia" options={{ title: 'Powiadomienia' }} />
      <Stack.Screen name="ustawienia-powiadomien" options={{ title: 'Ustawienia powiadomień' }} />
      <Stack.Screen name="weryfikacja" options={{ title: 'Weryfikacja' }} />
    </Stack>
  );
}
