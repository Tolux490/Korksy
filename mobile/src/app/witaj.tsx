import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { AppText, Button, Field, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL } from '@/lib/api';
import { type SignupCompletion, useSession } from '@/lib/session';

const ROLES: { value: SignupCompletion['role']; title: string; description: string }[] = [
  { value: 'parent', title: 'Rodzic', description: 'Rezerwuję lekcje dla dziecka' },
  { value: 'adult_student', title: 'Uczeń (18+)', description: 'Rezerwuję lekcje dla siebie' },
  { value: 'tutor', title: 'Korepetytor', description: 'Chcę uczyć i zarabiać na lekcjach' },
];

/** Pierwsze logowanie przez Google / Apple: rola i zgody (jak /witaj na stronie). */
export default function WelcomeScreen() {
  const c = useColors();
  const { user, completeSignup, signOut } = useSession();
  const [role, setRole] = useState<SignupCompletion['role']>('parent');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!terms) return setError('Potwierdź, że masz 18 lat i akceptujesz regulamin.');
    setSaving(true);
    setError(await completeSignup({ role, fullName, adultAndTerms: true, marketing }));
    setSaving(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen edges={['top', 'bottom']}>
        <View style={{ gap: 4 }}>
          <AppText variant="title">Jeszcze jeden krok</AppText>
          <AppText variant="muted">Zalogowano jako {user?.email}. Powiedz nam, jak chcesz korzystać z Korków.</AppText>
        </View>

        <View style={{ gap: Spacing.sm }}>
          <AppText variant="label">Kim jesteś?</AppText>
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
            .
          </AppText>
        </View>
        <View style={styles.switchRow}>
          <Switch value={marketing} onValueChange={setMarketing} />
          <AppText variant="muted" style={{ flex: 1 }}>
            Chcę dostawać e-maile o nowościach (opcjonalnie).
          </AppText>
        </View>

        {error && <AppText style={{ color: c.destructive }}>{error}</AppText>}
        <Button title="Zaczynamy" loading={saving} onPress={submit} />
        <Button variant="ghost" title="To nie moje konto, wyloguj" onPress={signOut} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  option: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: 2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  link: { textDecorationLine: 'underline' },
});
