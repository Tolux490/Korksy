import { File, Paths } from 'expo-file-system';
import { router, type Href } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { AppText, Button, Card, Field, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL, apiGet, apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { isoToLocal } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { sunTimes } from '@/lib/sun';
import { supabase } from '@/lib/supabase';
import { useThemeMode, type ThemeMode } from '@/lib/theme-mode';

const ROLE_LABELS: Record<string, string> = {
  parent: 'Rodzic',
  adult_student: 'Uczeń (18+)',
  student_minor: 'Uczeń',
  tutor: 'Korepetytor',
  admin: 'Administrator',
};

interface Profile {
  fullName: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  marketing: boolean;
}

/** Konto: skróty do sekcji według roli, dane, hasło, kalendarz, dane osobowe i usunięcie konta (wymóg App Store). */
export default function AccountScreen() {
  const c = useColors();
  const { user, signOut } = useSession();
  const { data: profile, reload } = useApi<Profile>('/api/v1/me/profile');
  const role = user?.role;

  const links: { title: string; description: string; href: Href }[] =
    role === 'tutor'
      ? [
          { title: 'Zarobki', description: 'Ten miesiąc, do wypłaty, historia', href: '/zarobki' },
          { title: 'Uczniowie', description: 'Lista, historia lekcji, zaproszenia', href: '/uczniowie' },
          { title: 'Grafik i urlopy', description: 'Godziny pracy, wolne dni, Twój kalendarz', href: '/grafik' },
          { title: 'Profil i cennik', description: 'Opis, zdjęcie, przedmioty i ceny', href: '/profil' },
          { title: 'Weryfikacja', description: 'Dokument tożsamości i zaświadczenie', href: '/weryfikacja' },
        ]
      : role === 'parent'
        ? [
            { title: 'Dzieci', description: 'Profile uczniów: imię, poziom, cele', href: '/dzieci' },
            { title: 'Płatności i saldo', description: 'Historia, potwierdzenia, wypłata salda', href: '/platnosci' },
          ]
        : role === 'adult_student'
          ? [{ title: 'Płatności i saldo', description: 'Historia, potwierdzenia, wypłata salda', href: '/platnosci' }]
          : [];

  return (
    <Screen edges={['top']}>
      <AppText variant="title">Konto</AppText>
      <Card>
        <View style={{ gap: 2 }}>
          <AppText variant="heading">{profile?.fullName ?? user?.fullName}</AppText>
          <AppText variant="muted">{user?.email}</AppText>
        </View>
        <AppText variant="small">{role ? ROLE_LABELS[role] : ''}</AppText>
      </Card>

      {links.length > 0 && (
        <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
          {links.map((l, i) => (
            <Pressable
              key={l.title}
              onPress={() => router.push(l.href)}
              style={({ pressed }) => [styles.link, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.7 }]}
            >
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: '600' }}>{l.title}</AppText>
                <AppText variant="muted">{l.description}</AppText>
              </View>
              <AppText variant="muted">›</AppText>
            </Pressable>
          ))}
        </View>
      )}

      {role === 'tutor' && (
        <Card>
          <AppText variant="heading">Na stronie</AppText>
          <AppText variant="muted">Wypłaty (konto Stripe) i plan Pro ustawiasz na stronie.</AppText>
          <View style={styles.row}>
            <Button size="sm" variant="outline" title="Wypłaty" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/tutor/wyplaty`)} />
            <Button size="sm" variant="outline" title="Plan Pro" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/tutor/plan`)} />
          </View>
        </Card>
      )}

      <AppearanceCard />

      {profile && <ProfileForm profile={profile} minor={role === 'student_minor'} onSaved={reload} />}
      <PasswordForm />
      {role !== 'admin' && <CalendarCard tutor={role === 'tutor'} />}
      <DataCard canDelete={role === 'parent' || role === 'adult_student' || role === 'tutor'} onDeleted={signOut} />

      <View style={styles.row}>
        <Button size="sm" variant="ghost" title="Regulamin" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/regulamin`)} />
        <Button size="sm" variant="ghost" title="Prywatność" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/polityka-prywatnosci`)} />
      </View>
      <Button variant="outline" title="Wyloguj" onPress={signOut} />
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

/** Lekcje w kalendarzu Google / Apple (prywatny link, odświeża się sam). */
function CalendarCard({ tutor }: { tutor: boolean }) {
  const { data, setData } = useApi<{ url: string | null }>('/api/v1/me/calendar');
  const url = data?.url;
  if (!url) return null;
  const webcal = url.replace(/^https?:\/\//, 'webcal://');

  return (
    <Card>
      <AppText variant="heading">{tutor ? 'Twoje lekcje w kalendarzu' : 'Lekcje w Twoim kalendarzu'}</AppText>
      <AppText variant="muted">Nowe rezerwacje, zmiany terminów i odwołania pojawią się same w kalendarzu telefonu.</AppText>
      <Button title="Dodaj do kalendarza Apple" onPress={() => Linking.openURL(webcal)} />
      <Button
        variant="outline"
        title="Dodaj do Google Calendar"
        onPress={() => Linking.openURL(`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`)}
      />
      <Button
        size="sm"
        variant="ghost"
        title="Wygeneruj nowy link (stary przestanie działać)"
        onPress={async () => setData(await apiPost<{ url: string }>('/api/v1/me/calendar'))}
      />
    </Card>
  );
}

/** Kopia danych (RODO) i usunięcie konta. */
function DataCard({ canDelete, onDeleted }: { canDelete: boolean; onDeleted: () => void }) {
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');
  const { data: deletion } = useApi<{ blockers: string[] }>(canDelete ? '/api/v1/me/deletion' : null);
  const c = useColors();

  async function exportData() {
    setExporting(true);
    try {
      const res = await apiGet<{ fileName: string; data: unknown }>('/api/v1/me/export');
      const file = new File(Paths.cache, res.fileName);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(res.data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Moje dane z Korki' });
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  function deleteAccount() {
    Alert.alert('Usunąć konto?', 'Od razu Cię wylogujemy. Po 30 dniach usuniemy dane osobowe. Tej operacji nie cofniesz samodzielnie.', [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń konto',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await apiPost('/api/v1/me/deletion', { confirm });
            Alert.alert('Konto usunięte', 'Jeśli to pomyłka, napisz do nas w ciągu 30 dni.');
            onDeleted();
          } catch (e) {
            Alert.alert('Nie udało się', errorMessage(e));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  }

  return (
    <Card>
      <AppText variant="heading">Twoje dane</AppText>
      <AppText variant="muted">Kopia wszystkiego, co o Tobie przechowujemy: profil, lekcje, płatności, wiadomości (plik JSON).</AppText>
      <Button variant="outline" title="Pobierz moje dane" loading={exporting} onPress={exportData} />
      {canDelete && (
        <View style={[styles.danger, { borderColor: c.destructive }]}>
          <AppText style={{ fontWeight: '600' }}>Usuń konto</AppText>
          {deletion && deletion.blockers.length > 0 ? (
            deletion.blockers.map((b) => (
              <AppText key={b} variant="muted">
                • {b}
              </AppText>
            ))
          ) : (
            <>
              <Field label="Wpisz USUŃ, żeby potwierdzić" value={confirm} onChangeText={setConfirm} />
              <Button variant="outline" title="Usuń konto" disabled={confirm.trim().toUpperCase() !== 'USUŃ'} loading={deleting} onPress={deleteAccount} />
            </>
          )}
        </View>
      )}
    </Card>
  );
}

/** Motyw: jak w telefonie, jasny, ciemny albo według pory dnia (ciemny od zachodu do wschodu słońca). */
function AppearanceCard() {
  const c = useColors();
  const { mode, setMode } = useThemeMode();
  const sun = sunTimes(new Date());
  const time = (d: Date) => isoToLocal(d.toISOString()).time;
  const options: { value: ThemeMode; title: string; description: string }[] = [
    { value: 'system', title: 'Jak w telefonie', description: 'Zmienia się razem z ustawieniem telefonu' },
    { value: 'light', title: 'Jasny', description: 'Zawsze jasne tło' },
    { value: 'dark', title: 'Ciemny', description: 'Zawsze ciemne tło' },
    { value: 'sun', title: 'Według pory dnia', description: `Ciemny od zachodu słońca (dziś ${time(sun.sunset)}) do wschodu (${time(sun.sunrise)})` },
  ];
  return (
    <Card>
      <AppText variant="heading">Wygląd</AppText>
      <View style={[styles.list, { borderColor: c.border }]}>
        {options.map((o, i) => {
          const selected = mode === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => setMode(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={({ pressed }) => [styles.option, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.7 }]}
            >
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: selected ? '600' : '400' }}>{o.title}</AppText>
                <AppText variant="muted">{o.description}</AppText>
              </View>
              <View style={[styles.radio, { borderColor: selected ? c.primary : c.border }]}>
                {selected && <View style={[styles.radioDot, { backgroundColor: c.primary }]} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md, paddingHorizontal: Spacing.md },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, overflow: 'hidden' },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  danger: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm, marginTop: Spacing.sm },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, fontSize: 16 },
});
