import type { ApiUser } from '@korki/api-types';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

import { ApiError, apiGet, apiPost, errorMessage } from './api';
import { clearCache } from './cache';
import { registerForPush, unregisterPush } from './push';
import { supabase } from './supabase';

export type OAuthProvider = 'google' | 'apple';

export interface SignupCompletion {
  role: 'parent' | 'adult_student' | 'tutor';
  fullName: string;
  adultAndTerms: boolean;
  marketing: boolean;
}

interface SessionState {
  /** true, dopóki nie wiemy, czy ktoś jest zalogowany */
  loading: boolean;
  session: Session | null;
  user: ApiUser | null;
  /** komunikat na ekranie logowania (np. konto zawieszone) */
  notice: string | null;
  /** logowania zewnętrzne włączone w Supabase (przyciski tylko dla działających) */
  providers: Record<OAuthProvider, boolean>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signInWith: (provider: OAuthProvider) => Promise<string | null>;
  completeSignup: (input: SignupCompletion) => Promise<string | null>;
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
  const [providers, setProviders] = useState<Record<OAuthProvider, boolean>>({ google: false, apple: false });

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
      if (!me.signupIncomplete) void registerForPush();
    } catch (e) {
      // konto zawieszone / usunięte / sesja nieważna: wylogowanie z komunikatem
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setNotice(e.message);
        clearCache();
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
      } else {
        setSession(next);
        setNotice(errorMessage(e));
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
    // które logowania zewnętrzne działają (Authentication → Providers w Supabase)
    fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY! } })
      .then((r) => r.json())
      .then((s: { external?: Record<string, boolean> }) => setProviders({ google: !!s.external?.google, apple: !!s.external?.apple }))
      .catch(() => undefined);
    return () => data.subscription.unsubscribe();
  }, [loadUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (!error) return null;
    if (error.code === 'email_not_confirmed') return 'Najpierw potwierdź adres e-mail. Link wysłaliśmy po rejestracji.';
    if (error.status === 429) return 'Za dużo prób. Odczekaj chwilę i spróbuj ponownie.';
    return 'Nieprawidłowy e-mail lub hasło.';
  }, []);

  /** Google / Apple w przeglądarce systemowej, powrót do aplikacji z kodem (PKCE). */
  const signInWith = useCallback(async (provider: OAuthProvider) => {
    const redirectTo = Linking.createURL('auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
    if (error || !data.url) return 'Nie udało się rozpocząć logowania. Spróbuj ponownie.';
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return null; // użytkownik zamknął okno
    const code = new URL(result.url).searchParams.get('code');
    if (!code) return 'Logowanie zostało przerwane. Spróbuj ponownie.';
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    return exchangeError ? 'Nie udało się zalogować. Spróbuj ponownie.' : null;
  }, []);

  const completeSignup = useCallback(async (input: SignupCompletion) => {
    try {
      const me = await apiPost<ApiUser>('/api/v1/me/complete-signup', input);
      setUser(me);
      void registerForPush();
      return null;
    } catch (e) {
      return errorMessage(e);
    }
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush();
    clearCache();
    await supabase.auth.signOut();
  }, []);

  return (
    <SessionContext
      value={{ loading, session: user ? session : null, user, notice, providers, signIn, signInWith, completeSignup, signOut }}
    >
      {children}
    </SessionContext>
  );
}
