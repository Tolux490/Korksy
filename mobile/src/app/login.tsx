import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL } from '@/lib/api';
import { BRAND_NAME } from '@/lib/brand';
import { useSession } from '@/lib/session';

export default function LoginScreen() {
  const c = useColors();
  const { signIn, signInWith, providers, notice } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [oauthPending, setOauthPending] = useState<string | null>(null);

  async function oauth(provider: 'google' | 'apple') {
    setOauthPending(provider);
    setError(await signInWith(provider));
    setOauthPending(null);
  }

  async function submit() {
    if (!email.trim() || !password) return setError('Podaj e-mail i hasło.');
    setPending(true);
    setError(await signIn(email, password));
    setPending(false);
  }

  const input = [styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.card }];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={require('@/assets/images/logo-mark.png')} style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
              <AppText variant="title" style={{ fontSize: 32 }}>
                {BRAND_NAME}
              </AppText>
            </View>
            <AppText variant="muted">Zaloguj się tym samym kontem co na stronie.</AppText>
          </View>

          {notice && <AppText style={{ color: c.destructive }}>{notice}</AppText>}

          {/* tylko logowania włączone w Supabase; Apple wymagane przez App Store, gdy jest Google */}
          {(providers.apple || providers.google) && (
            <View style={{ gap: Spacing.sm }}>
              {providers.apple && <Button variant="outline" title="Kontynuuj z Apple" loading={oauthPending === 'apple'} onPress={() => oauth('apple')} />}
              {providers.google && <Button variant="outline" title="Kontynuuj z Google" loading={oauthPending === 'google'} onPress={() => oauth('google')} />}
              <AppText variant="muted" style={{ textAlign: 'center' }}>albo e-mailem</AppText>
            </View>
          )}

          <View style={{ gap: Spacing.md }}>
            <View style={{ gap: 6 }}>
              <AppText variant="label">E-mail</AppText>
              <TextInput
                style={input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="username"
                placeholder="ty@przyklad.pl"
                placeholderTextColor={c.textMuted}
              />
            </View>
            <View style={{ gap: 6 }}>
              <AppText variant="label">Hasło</AppText>
              <TextInput
                style={input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="current-password"
                textContentType="password"
                onSubmitEditing={submit}
                returnKeyType="go"
              />
            </View>
            {error && <AppText style={{ color: c.destructive }}>{error}</AppText>}
            <Button title="Zaloguj się" onPress={submit} loading={pending} />
          </View>

          <View style={{ gap: Spacing.sm }}>
            <Button variant="ghost" title="Nie pamiętam hasła" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/logowanie`)} />
            <Button variant="outline" title="Załóż konto" onPress={() => router.push('/rejestracja')} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xl, gap: Spacing.xl, maxWidth: 480, width: '100%', alignSelf: 'center' },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, fontSize: 16 },
});
