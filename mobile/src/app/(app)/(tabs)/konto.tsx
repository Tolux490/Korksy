import type { TutorProfileData } from '@korki/api-types';
import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Field, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL, apiGet, apiPost, errorMessage, useApi } from '@/lib/api';
import { isoToLocal } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { sunTimes } from '@/lib/sun';
import { useThemeMode, type ThemeMode } from '@/lib/theme-mode';

const ROLE_LABELS: Record<string, string> = {
  parent: 'Rodzic',
  adult_student: 'Uczeń (18+)',
  student_minor: 'Uczeń',
  tutor: 'Korepetytor',
  admin: 'Administrator',
};

type MenuLink = { title: string; description: string; href: Href };

/** Konto: nagłówek ze zdjęciem (edycja profilu), skróty według roli, ustawienia, kalendarz, dane osobowe i usunięcie konta (wymóg App Store). */
export default function AccountScreen() {
  const { user, signOut } = useSession();
  const role = user?.role;
  const { data: me } = useApi<{ fullName: string }>('/api/v1/me/profile');
  const { data: tutor } = useApi<TutorProfileData>(role === 'tutor' ? '/api/v1/tutor/profile' : null);

  const subjects = tutor?.offerings.map((o) => o.subject).join(', ');
  const links: MenuLink[] =
    role === 'tutor'
      ? [
          { title: 'Przedmioty i ceny', description: subjects || 'Czego uczysz i za ile', href: '/cennik' },
          { title: 'Zarobki', description: 'Ten miesiąc, do wypłaty, historia', href: '/zarobki' },
          { title: 'Uczniowie', description: 'Lista, historia lekcji, zaproszenia', href: '/uczniowie' },
          { title: 'Grafik i urlopy', description: 'Godziny pracy, wolne dni, Twój kalendarz', href: '/grafik' },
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
      <ProfileHeader
        name={me?.fullName ?? user?.fullName ?? ''}
        subtitle={role === 'tutor' ? tutorStatus(tutor) : role ? ROLE_LABELS[role] : ''}
        email={user?.email ?? ''}
        photoUrl={tutor?.photoUrl ?? null}
        editLabel={role === 'tutor' ? 'Edytuj profil' : 'Edytuj dane'}
        onPress={() => router.push(role === 'tutor' ? '/profil' : '/dane')}
      />

      {links.length > 0 && <MenuList links={links} />}
      <MenuList links={[{ title: 'Dane i hasło', description: 'Imię, telefon, miasto, zmiana hasła', href: '/dane' }]} />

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

function tutorStatus(tutor: TutorProfileData | null): string {
  if (!tutor) return 'Korepetytor';
  if (tutor.status !== 'active') return 'Korepetytor · profil w szkicu';
  return tutor.vacationMode ? 'Korepetytor · profil ukryty (wakacje)' : 'Korepetytor · profil widoczny';
}

/** Zdjęcie (albo inicjały), imię i ołówek: stuknięcie otwiera edycję profilu. */
function ProfileHeader({
  name,
  subtitle,
  email,
  photoUrl,
  editLabel,
  onPress,
}: {
  name: string;
  subtitle: string;
  email: string;
  photoUrl: string | null;
  editLabel: string;
  onPress: () => void;
}) {
  const c = useColors();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={editLabel}
      style={({ pressed }) => [styles.header, { backgroundColor: c.card, borderColor: c.border }, pressed && { opacity: 0.8 }]}
    >
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.avatar} contentFit="cover" />
      ) : (
        <View style={[styles.avatar, { backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }]}>
          <AppText variant="heading">{initials}</AppText>
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="heading" numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="small" numberOfLines={1}>
          {subtitle}
        </AppText>
        <AppText variant="muted" numberOfLines={1}>
          {email}
        </AppText>
      </View>
      <View style={[styles.edit, { backgroundColor: c.muted }]}>
        <SymbolView name={{ ios: 'pencil' }} size={16} tintColor={c.text} fallback={<AppText>✎</AppText>} />
      </View>
    </Pressable>
  );
}

function MenuList({ links }: { links: MenuLink[] }) {
  const c = useColors();
  return (
    <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
      {links.map((l, i) => (
        <Pressable
          key={l.title}
          onPress={() => router.push(l.href)}
          style={({ pressed }) => [styles.link, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.7 }]}
        >
          <View style={{ flex: 1 }}>
            <AppText style={{ fontWeight: '600' }}>{l.title}</AppText>
            <AppText variant="muted" numberOfLines={1}>
              {l.description}
            </AppText>
          </View>
          <AppText variant="muted">›</AppText>
        </Pressable>
      ))}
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
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  edit: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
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
