import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';

import './local-storage';

const KEY = 'korki.storeReviewAt';
const EVERY_DAYS = 120;

/**
 * Prośba o ocenę aplikacji w App Store / Google Play: tylko po dobrym doświadczeniu (5 gwiazdek dla korepetytora)
 * i najwyżej raz na kilka miesięcy. System i tak sam decyduje, czy okienko pokazać.
 */
export async function askForStoreReview(): Promise<void> {
  try {
    if (Platform.OS === 'web' || !(await StoreReview.isAvailableAsync())) return;
    const last = Number(globalThis.localStorage?.getItem(KEY) ?? 0);
    if (Date.now() - last < EVERY_DAYS * 86_400_000) return;
    globalThis.localStorage?.setItem(KEY, String(Date.now()));
    await StoreReview.requestReview();
  } catch {
    // brak sklepu (np. Expo Go) albo pamięci: nic nie robimy
  }
}
