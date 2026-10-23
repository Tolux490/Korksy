import { Stack } from 'expo-router';

import { useColors } from '@/constants/theme';

/** Zakładki na dole, a szczegóły (lekcja, rozmowa, profil, rezerwacja) otwierają się nad nimi. */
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
    </Stack>
  );
}
