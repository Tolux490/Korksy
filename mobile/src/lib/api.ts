import type { ApiErrorBody } from '@korki/api-types';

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
export async function apiGet<T>(path: string): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'unauthorized', 'Zaloguj się ponownie.');

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  } catch {
    throw new ApiError(0, 'network', 'Brak połączenia z internetem.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(res.status, body?.error ?? 'error', body?.message ?? 'Coś poszło nie tak. Spróbuj ponownie.');
  }
  return (await res.json()) as T;
}
