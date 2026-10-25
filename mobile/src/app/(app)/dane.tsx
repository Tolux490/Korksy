import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Alert, Modal, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';

import { InfoList, InfoRow } from '@/components/info-list';
import { AppText, Button, Field, Loading, Screen, SectionHeader } from '@/components/ui';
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

type Editable = 'fullName' | 'phone' | 'city';

const FIELDS: Record<Editable, { title: string; placeholder?: string; keyboardType?: TextInputProps['keyboardType'] }> = {
  fullName: { title: 'Imię i nazwisko' },
  phone: { title: 'Telefon', placeholder: 'np. 600 100 200', keyboardType: 'phone-pad' },
  city: { title: 'Miasto', placeholder: 'np. Warszawa' },
};

/** Dane konta jak "Account" w Fiverr: lista wierszy (etykieta + wartość), edycja po stuknięciu w panelu z dołu. */
export default function AccountDataScreen() {
  const { user } = useSession();
  const { data: profile, reload } = useApi<Profile>('/api/v1/me/profile');
  const [editing, setEditing] = useState<Editable | null>(null);
  const [password, setPassword] = useState(false);
  if (!profile) return <Loading />;
  const minor = user?.role === 'student_minor';

  async function save(patch: Partial<Profile>) {
    try {
      const { fullName, phone, city, marketing } = { ...profile!, ...patch };
      await apiPut('/api/v1/me/profile', { fullName, phone: phone ?? '', city: city ?? '', marketing });
      reload();
      return true;
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
      return false;
    }
  }

  return (
    <Screen>
      <SectionHeader title="Dane konta" />
      <InfoList>
        <InfoRow first icon={{ ios: 'person', md: 'person' }} label="Imię i nazwisko" value={profile.fullName} onPress={() => setEditing('fullName')} />
        <InfoRow icon={{ ios: 'envelope', md: 'mail' }} label="E-mail" value={profile.email ?? 'brak'} />
        {!minor && (
          <>
            <InfoRow icon={{ ios: 'phone', md: 'call' }} label="Telefon" value={profile.phone || 'Dodaj (opcjonalnie)'} onPress={() => setEditing('phone')} />
            <InfoRow icon={{ ios: 'building.2', md: 'location_city' }} label="Miasto" value={profile.city || 'Dodaj (opcjonalnie)'} onPress={() => setEditing('city')} />
          </>
        )}
      </InfoList>

      {!minor && (
        <>
          <SectionHeader title="Zgody" />
          <InfoList>
            <InfoRow
              first
              icon={{ ios: 'megaphone', md: 'campaign' }}
              label="Opcjonalnie"
              value="E-maile o nowościach"
              right={<Switch value={profile.marketing} onValueChange={(marketing) => void save({ marketing })} />}
            />
          </InfoList>
        </>
      )}

      <SectionHeader title="Zarządzanie kontem" />
      <InfoList>
        <InfoRow first icon={{ ios: 'lock', md: 'lock' }} label="Bezpieczeństwo" value="Zmień hasło" onPress={() => setPassword(true)} />
        <InfoRow icon={{ ios: 'hand.raised', md: 'privacy_tip' }} label="Prywatność" value="Twoje dane, pobranie i usunięcie konta" onPress={() => router.push('/prywatnosc')} />
      </InfoList>

      {editing && (
        <EditSheet
          key={editing}
          title={FIELDS[editing].title}
          initial={profile[editing] ?? ''}
          placeholder={FIELDS[editing].placeholder}
          keyboardType={FIELDS[editing].keyboardType}
          onClose={() => setEditing(null)}
          onSave={async (value) => {
            if (await save({ [editing]: value })) setEditing(null);
          }}
        />
      )}
      {password && <PasswordSheet onClose={() => setPassword(false)} />}
    </Screen>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: c.background }]}>
        <View style={styles.sheetHeader}>
          <AppText variant="title" style={{ flex: 1, fontSize: 24 }}>
            {title}
          </AppText>
          <Button size="sm" variant="ghost" title="Anuluj" onPress={onClose} />
        </View>
        {children}
      </View>
    </Modal>
  );
}

function EditSheet({
  title,
  initial,
  placeholder,
  keyboardType,
  onSave,
  onClose,
}: {
  title: string;
  initial: string;
  placeholder?: string;
  keyboardType?: TextInputProps['keyboardType'];
  onSave: (value: string) => Promise<void>;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  return (
    <Sheet title={title} onClose={onClose}>
      <Field label={title} value={value} onChangeText={setValue} placeholder={placeholder} keyboardType={keyboardType} />
      <Button
        variant="accent"
        title="Zapisz"
        loading={saving}
        onPress={async () => {
          setSaving(true);
          await onSave(value.trim());
          setSaving(false);
        }}
      />
    </Sheet>
  );
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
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
    Alert.alert('Zapisano', 'Hasło zmienione.');
    onClose();
  }

  return (
    <Sheet title="Zmień hasło" onClose={onClose}>
      <SecureField label="Nowe hasło (min. 8 znaków)" value={password} onChangeText={setPassword} />
      <SecureField label="Powtórz hasło" value={confirm} onChangeText={setConfirm} />
      <Button variant="accent" title="Zmień hasło" loading={saving} disabled={!password} onPress={save} />
    </Sheet>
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
  sheet: { flex: 1, padding: Spacing.lg, gap: Spacing.lg },
  sheetHeader: { flexDirection: 'row', alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, fontSize: 16 },
});
