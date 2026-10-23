import './local-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

/** Ta sama baza co strona. Sesja w localStorage (expo-sqlite), więc logowanie przetrwa restart aplikacji. */
export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // logowanie Google / Apple: kod w adresie powrotu wymieniany na sesję (exchangeCodeForSession)
    flowType: 'pkce',
  },
});

// odświeżanie tokenu tylko gdy aplikacja jest na ekranie
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
