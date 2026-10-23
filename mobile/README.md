# Korki — aplikacja mobilna (Expo)

Jedna aplikacja dla wszystkich ról: po zalogowaniu zakładki zależą od konta (korepetytor: Dziś, Wiadomości, Konto).
Dane z tej samej bazy co strona; aplikacja woła API strony `/api/v1/*` z tokenem użytkownika (RLS jak na stronie).

## Uruchomienie na telefonie

1. Zainstaluj **Expo Go** (App Store / Google Play).
2. Telefon i komputer w tej samej sieci Wi-Fi.
3. `npm install` (raz), potem `npx expo start` w folderze `mobile/`.
4. Zeskanuj kod QR: iPhone aparatem, Android w Expo Go.

Gdy Wi-Fi nie łączy (np. sieć firmowa): `npx expo start --tunnel`.

## Konfiguracja

`.env` (wartości publiczne, te same są w kodzie strony):
- `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_API_URL` — domyślnie produkcja; lokalnie `http://<IP komputera>:3000`

Typy odpowiedzi API: `../src/lib/api-types.ts` (import `@korki/api-types`, tylko `import type`).

## Sprawdzanie

```
npx tsc --noEmit
npx expo lint
npx expo-doctor
```

Podgląd w przeglądarce (tylko do pracy): `npx expo start --web`.
