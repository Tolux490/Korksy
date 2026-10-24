import { Alert, Linking } from 'react-native';

/**
 * Odmowa dostępu (aparat, zdjęcia, powiadomienia): telefon nie zapyta drugi raz, więc od razu
 * proponujemy przejście do ustawień tej aplikacji w telefonie.
 */
export function permissionDenied(what: string) {
  Alert.alert('Brak dostępu', `Zezwól aplikacji Korki na dostęp: ${what}. Zrobisz to w ustawieniach telefonu.`, [
    { text: 'Nie teraz', style: 'cancel' },
    { text: 'Otwórz ustawienia', onPress: () => void Linking.openSettings() },
  ]);
}

/** Błąd „brak dostępu” rzucany z pomocników (np. wybór zdjęcia); ekran pokazuje wtedy permissionDenied. */
export class PermissionError extends Error {
  constructor(public what: string) {
    super(`Brak dostępu: ${what}`);
  }
}
