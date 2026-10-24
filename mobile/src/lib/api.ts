import type { ApiErrorBody } from '@korki/api-types';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { readCache, setOffline, writeCache } from './cache';
import { supabase } from './supabase';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://korki-six.vercel.app').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Zapytanie do API strony z tokenem zalogowanego użytkownika (serwer sprawdza uprawnienia tak jak na stronie). */
async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'unauthorized', 'Zaloguj się ponownie.');

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    setOffline(true);
    throw new ApiError(0, 'network', 'Brak połączenia z internetem.');
  }
  setOffline(false);
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(res.status, err?.error ?? 'error', err?.message ?? 'Coś poszło nie tak. Spróbuj ponownie.');
  }
  return (await res.json()) as T;
}

export const apiGet = <T>(path: string) => request<T>('GET', path);
export const apiPost = <T>(path: string, body: unknown = {}) => request<T>('POST', path, body);
export const apiPut = <T>(path: string, body: unknown) => request<T>('PUT', path, body);
export const apiDelete = <T>(path: string, body: unknown) => request<T>('DELETE', path, body);

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Coś poszło nie tak. Spróbuj ponownie.');

/**
 * Dane z API, odświeżane przy każdym wejściu na ekran; reload() np. do przeciągnięcia w dół.
 * Od razu pokazuje ostatnio pobraną wersję (także bez internetu), potem podmienia na świeżą.
 */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(() => (path ? readCache<T>(path) : null));
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef(path);
  useEffect(() => {
    current.current = path;
  }, [path]);

  const load = useCallback(async () => {
    if (!path) return;
    try {
      const next = await apiGet<T>(path);
      if (current.current !== path) return;
      setData(next);
      setError(null);
      writeCache(path, next);
    } catch (e) {
      if (current.current !== path) return;
      setError(errorMessage(e));
      // bez internetu: ostatnia zapisana wersja zamiast pustego ekranu
      if (e instanceof ApiError && e.code === 'network') setData((d) => d ?? readCache<T>(path));
    }
  }, [path]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const reload = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { data, error, refreshing, reload, setData };
}
