import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { AppText, Button, Field, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL, ApiError } from '@/lib/api';

const ROLES = [
  { value: 'parent', title: 'Rodzic', description: 'Rezerwuję lekcje dla dziecka' },
  { value: 'adult_student', title: 'Uczeń (18+)', description: 'Rezerwuję lekcje dla siebie' },
  { value: 'tutor', title: 'Korepetytor', description: 'Chcę uczyć i zarabiać na lekcjach' },
] as const;

/** Rejestracja w aplikacji: te same pola i zgody co na stronie; potwierdzenie e-mailem, potem logowanie. */
export default function SignUpScreen() {
  const c = useColors();
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('parent');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!terms) return setError('Potwierdź, że masz 18 lat i akceptujesz regulamin.');
    setBusy(true);
    setError(null);
    try {
      // bez logowania: zwykłe zapytanie do API rejestracji (limity prób jak na stronie)
      const res = await fetch(`${API_URL}/api/v1/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, fullName, email, password, adultAndTerms: true, marketing }),
      });
      const body = (await res.json()) as { message?: string };
      if (!res.ok) throw new ApiError(res.status, 'error', body.message ?? 'Nie udało się założyć konta.');
      Alert.alert('Prawie gotowe', body.message ?? 'Sprawdź skrzynkę.', [{ text: 'OK', onPress: () => router.replace('/login') }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się założyć konta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen edges={['top', 'bottom']}>
        <AppText variant="title">Załóż konto</AppText>
        <View style={{ gap: Spacing.sm }}>
          {ROLES.map((r) => (
            <Pressable
              key={r.value}
              onPress={() => setRole(r.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: role === r.value }}
              style={[styles.option, { borderColor: role === r.value ? c.primary : c.border, backgroundColor: role === r.value ? c.primarySoft : c.card }]}
            >
              <AppText style={{ fontWeight: '600' }}>{r.title}</AppText>
              <AppText variant="muted">{r.description}</AppText>
            </Pressable>
          ))}
        </View>
        <Field label="Imię i nazwisko" value={fullName} onChangeText={setFullName} hint={role === 'tutor' ? 'Na profilu pokażemy tylko imię i pierwszą literę nazwiska.' : undefined} />
        <View style={{ gap: 6 }}>
          <AppText variant="label">E-mail</AppText>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.card }]}
          />
        </View>
        <View style={{ gap: 6 }}>
          <AppText variant="label">Hasło (min. 8 znaków)</AppText>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.card }]}
          />
        </View>
        <View style={styles.switchRow}>
          <Switch value={terms} onValueChange={setTerms} />
          <AppText variant="small" style={{ flex: 1 }}>
            Mam ukończone 18 lat i akceptuję{' '}
            <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/regulamin`)}>
              regulamin
            </Text>{' '}
            oraz{' '}
            <Text style={styles.link} onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/polityka-prywatnosci`)}>
              politykę prywatności
            </Text>
            .{role === 'parent' ? ' Konto dla dziecka założysz później.' : ''}
          </AppText>
        </View>
        <View style={styles.switchRow}>
          <Switch value={marketing} onValueChange={setMarketing} />
          <AppText variant="muted" style={{ flex: 1 }}>
            Chcę dostawać e-maile o nowościach (opcjonalnie).
          </AppText>
        </View>
        {error && <AppText style={{ color: c.destructive }}>{error}</AppText>}
        <Button title="Załóż konto" loading={busy} disabled={!fullName.trim() || !email.trim() || password.length < 8} onPress={submit} />
        <Button variant="ghost" title="Mam już konto" onPress={() => router.replace('/login')} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  option: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: 2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, fontSize: 16 },
  link: { textDecorationLine: 'underline' },
});
