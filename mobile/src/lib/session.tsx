import type { ApiUser } from '@korki/api-types';
import type { Session } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

import { ApiError, apiGet } from './api';
import { supabase } from './supabase';

interface SessionState {
  /** true, dopóki nie wiemy, czy ktoś jest zalogowany */
  loading: boolean;
  session: Session | null;
  user: ApiUser | null;
  /** komunikat na ekranie logowania (np. konto zawieszone) */
  notice: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function useSession(): SessionState {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession poza SessionProvider');
  return value;
}

/** Zalogowany użytkownik: sesja Supabase + profil z /api/v1/me (rola decyduje o zakładkach). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadUser = useCallback(async (next: Session | null) => {
    if (!next) {
      setUser(null);
      setSession(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiGet<ApiUser>('/api/v1/me');
      setUser(me);
      setSession(next);
      setNotice(null);
    } catch (e) {
      // konto zawieszone / usunięte / sesja nieważna: wylogowanie z komunikatem
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setNotice(e.message);
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
      } else {
        // brak sieci: zostajemy zalogowani, ekrany pokażą błąd i przycisk ponowienia
        setSession(next);
        setNotice(e instanceof Error ? e.message : null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => loadUser(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // bez await w tym callbacku (Supabase blokuje się przy wywołaniach auth w środku), stąd setTimeout
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(() => void loadUser(next), 0);
      else if (event === 'TOKEN_REFRESHED') setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [loadUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (!error) return null;
    if (error.code === 'email_not_confirmed') return 'Najpierw potwierdź adres e-mail. Link wysłaliśmy po rejestracji.';
    if (error.status === 429) return 'Za dużo prób. Odczekaj chwilę i spróbuj ponownie.';
    return 'Nieprawidłowy e-mail lub hasło.';
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return (
    <SessionContext value={{ loading, session: user ? session : null, user, notice, signIn, signOut }}>{children}</SessionContext>
  );
}
