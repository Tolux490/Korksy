import { useSyncExternalStore } from 'react';

import './local-storage';

/**
 * Ostatnio pobrane dane ekranów (w pamięci aplikacji na telefonie), żeby bez internetu było widać
 * lekcje, wiadomości i plan dnia. Czyszczone przy wylogowaniu. Plus stan „brak internetu” do paska u dołu.
 */
const PREFIX = 'korki.cache:';
const INDEX = 'korki.cache.keys';
const MAX_CHARS = 300_000;

const storage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function readCache<T>(path: string): T | null {
  try {
    const raw = storage()?.getItem(PREFIX + path);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeCache(path: string, data: unknown): void {
  try {
    const s = storage();
    if (!s) return;
    const raw = JSON.stringify(data);
    if (raw.length > MAX_CHARS) return;
    s.setItem(PREFIX + path, raw);
    const keys = new Set<string>(JSON.parse(s.getItem(INDEX) ?? '[]'));
    if (!keys.has(path)) {
      keys.add(path);
      s.setItem(INDEX, JSON.stringify([...keys]));
    }
  } catch {
    // pełna pamięć: po prostu bez zapisu
  }
}

/** Wylogowanie: dane poprzedniego konta nie mogą zostać na telefonie. */
export function clearCache(): void {
  try {
    const s = storage();
    if (!s) return;
    for (const path of JSON.parse(s.getItem(INDEX) ?? '[]') as string[]) s.removeItem(PREFIX + path);
    s.removeItem(INDEX);
  } catch {
    // nic
  }
}

// --- brak internetu: ustawia request() w api.ts, czyta pasek w układzie aplikacji ---
let offline = false;
const listeners = new Set<() => void>();

export function setOffline(value: boolean) {
  if (offline === value) return;
  offline = value;
  listeners.forEach((l) => l());
}

export const useOffline = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => offline,
  );
