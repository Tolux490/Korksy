import "server-only";

/**
 * Czas bieżącego żądania dla komponentów serwerowych (renderowanych raz na żądanie).
 * Wydzielone, bo reguła czystości Reacta słusznie zabrania Date.now() w renderze
 * komponentów klienckich; tu odczyt czasu jest zamierzony.
 */
export function requestTime(): number {
  return Date.now();
}
