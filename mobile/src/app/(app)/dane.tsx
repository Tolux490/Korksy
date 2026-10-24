import { useState } from 'react';
import { Alert, StyleSheet, Switch, TextInput, View } from 'react-native';

import { AppText, Button, Card, Field, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiPut, errorMessage, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export interface Profile {
  fullName: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  marketing: boolean;
}

/** Dane konta (imię, telefon, miasto, zgoda na e-maile) i zmiana hasła. */
export default function AccountDataScreen() {
  const { user } = useSession();
  const { data: profile, reload } = useApi<Profile>('/api/v1/me/profile');
  if (!profile) return <Loading />;
  return (
    <Screen>
      <ProfileForm profile={profile} minor={user?.role === 'student_minor'} onSaved={reload} />
      <PasswordForm />
    </Screen>
  );
}

function ProfileForm({ profile, minor, onSaved }: { profile: Profile; minor: boolean; onSaved: () => void }) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [city, setCity] = useState(profile.city ?? '');
  const [marketing, setMarketing] = useState(profile.marketing);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await apiPut<{ message: string }>('/api/v1/me/profile', { fullName, phone, city, marketing });
      Alert.alert('Zapisano', res.message);
      onSaved();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <AppText variant="heading">Dane</AppText>
      <Field label="Imię i nazwisko" value={fullName} onChangeText={setFullName} />
      {!minor && (
        <>
          <Field label="Telefon (opcjonalnie)" value={phone} onChangeText={setPhone} placeholder="np. 600 100 200" />
          <Field label="Miasto (opcjonalnie)" value={city} onChangeText={setCity} />
          <View style={styles.switchRow}>
            <Switch value={marketing} onValueChange={setMarketing} />
            <AppText variant="small" style={{ flex: 1 }}>
              E-maile o nowościach
            </AppText>
          </View>
        </>
      )}
      <Button title="Zapisz" loading={saving} onPress={save} />
    </Card>
  );
}

function PasswordForm() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (password.length < 8) return Alert.alert('Za krótkie hasło', 'Hasło musi mieć co najmniej 8 znaków.');
    if (password !== confirm) return Alert.alert('Hasła się różnią', 'Wpisz to samo hasło dwa razy.');
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) return Alert.alert('Nie udało się', error.code === 'weak_password' ? 'To hasło jest za słabe.' : 'Spróbuj ponownie za chwilę.');
    setPassword('');
    setConfirm('');
    Alert.alert('Zapisano', 'Hasło zmienione.');
  }

  return (
    <Card>
      <AppText variant="heading">Zmiana hasła</AppText>
      <SecureField label="Nowe hasło" value={password} onChangeText={setPassword} />
      <SecureField label="Powtórz hasło" value={confirm} onChangeText={setConfirm} />
      <Button variant="outline" title="Zmień hasło" loading={saving} disabled={!password} onPress={save} />
    </Card>
  );
}

function SecureField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (v: string) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.card }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, fontSize: 16 },
});
