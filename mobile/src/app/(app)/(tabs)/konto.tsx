import type { InterestsData, NotificationsData, TutorProfileData } from '@korki/api-types';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { MenuSection, type MenuItem } from '@/components/menu';
import { AppText, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { THEME_LABELS, useThemeMode } from '@/lib/theme-mode';
import { BRAND_NAME } from '@/lib/brand';

const ROLE_LABELS: Record<string, string> = {
  parent: 'Rodzic',
  adult_student: 'Uczeń (18+)',
  student_minor: 'Uczeń',
  tutor: 'Korepetytor',
  admin: 'Administrator',
};

const FAVORITES: MenuItem = { icon: { ios: 'heart', md: 'favorite_border' }, title: 'Ulubieni', href: '/ulubieni' };
const STANDING: MenuItem = { icon: { ios: 'repeat', md: 'event_repeat' }, title: 'Stałe terminy', href: '/stale-terminy' };
const PAYMENTS: MenuItem = { icon: { ios: 'creditcard', md: 'credit_card' }, title: 'Płatności i saldo', href: '/platnosci' };

/** Konto jako menu: nagłówek ze zdjęciem (edycja profilu), sekcje z ikonami, wylogowanie, wersja aplikacji. */
export default function AccountScreen() {
  const c = useColors();
  const { user, signOut } = useSession();
  const { mode } = useThemeMode();
  const role = user?.role;
  const { data: me } = useApi<{ fullName: string }>('/api/v1/me/profile');
  const { data: tutor } = useApi<TutorProfileData>(role === 'tutor' ? '/api/v1/tutor/profile' : null);
  const payer = role === 'parent' || role === 'adult_student';
  const { data: interests } = useApi<InterestsData>(payer ? '/api/v1/me/interests' : null);
  const interestItem: MenuItem = {
    icon: { ios: 'books.vertical', md: 'library_books' },
    title: 'Twoje przedmioty',
    description: interests ? interests.subjects.filter((s) => interests.selected.includes(s.slug)).map((s) => s.name).join(', ') || 'Wybierz, z czego potrzebne są korepetycje' : undefined,
    href: '/przedmioty',
  };
  const { data: notifications } = useApi<NotificationsData>(role === 'admin' ? null : '/api/v1/notifications');

  const mine: MenuItem[] =
    role === 'tutor'
      ? [
          {
            icon: { ios: 'tag', md: 'sell' },
            title: 'Przedmioty i ceny',
            description: tutor?.offerings.map((o) => o.subject).join(', ') || undefined,
            href: '/cennik',
          },
          { icon: { ios: 'banknote', md: 'payments' }, title: 'Zarobki', href: '/zarobki' },
          { icon: { ios: 'person.2', md: 'group' }, title: 'Uczniowie', href: '/uczniowie' },
          STANDING,
          { icon: { ios: 'calendar', md: 'calendar_month' }, title: 'Grafik i urlopy', href: '/grafik' },
          { icon: { ios: 'checkmark.shield', md: 'verified_user' }, title: 'Weryfikacja', href: '/weryfikacja' },
        ]
      : role === 'parent'
        ? [interestItem, FAVORITES, STANDING, { icon: { ios: 'figure.and.child.holdinghands', md: 'family_restroom' }, title: 'Dzieci', href: '/dzieci' }, PAYMENTS]
        : role === 'adult_student'
          ? [interestItem, FAVORITES, STANDING, PAYMENTS]
          : [];

  // Stripe i plan Pro zostają na stronie (formularz Stripe; subskrypcji nie sprzedajemy w aplikacji)
  const web: MenuItem[] =
    role === 'tutor'
      ? [
          { icon: { ios: 'building.columns', md: 'account_balance' }, title: 'Wypłaty (Stripe)', url: `${API_URL}/tutor/wyplaty` },
          { icon: { ios: 'star', md: 'workspace_premium' }, title: 'Plan Pro', url: `${API_URL}/tutor/plan` },
        ]
      : [];

  const settings: MenuItem[] = [
    { icon: { ios: 'person.text.rectangle', md: 'badge' }, title: 'Dane i hasło', href: '/dane' },
    { icon: { ios: 'bell', md: 'notifications' }, title: 'Powiadomienia', href: '/ustawienia-powiadomien' },
    { icon: { ios: 'paintpalette', md: 'palette' }, title: 'Wygląd', value: THEME_LABELS[mode], href: '/wyglad' },
    ...(role !== 'admin' ? [{ icon: { ios: 'calendar.badge.plus', md: 'event_available' }, title: 'Kalendarz w telefonie', href: '/kalendarz' } as MenuItem] : []),
    { icon: { ios: 'lock.shield', md: 'shield_person' }, title: 'Twoje dane i konto', href: '/prywatnosc' },
  ];

  const help: MenuItem[] = [
    { icon: { ios: 'doc.text', md: 'gavel' }, title: 'Regulamin', url: `${API_URL}/regulamin` },
    { icon: { ios: 'hand.raised', md: 'policy' }, title: 'Polityka prywatności', url: `${API_URL}/polityka-prywatnosci` },
  ];

  return (
    <Screen edges={['top']} tabBar>
      <View style={styles.titleRow}>
        <AppText variant="title" style={{ flex: 1 }}>
          Konto
        </AppText>
        {role !== 'admin' && <Bell unread={notifications?.unread ?? 0} />}
      </View>
      <ProfileHeader
        name={me?.fullName ?? user?.fullName ?? ''}
        subtitle={role === 'tutor' ? tutorStatus(tutor) : role ? ROLE_LABELS[role] : ''}
        email={user?.email ?? ''}
        photoUrl={tutor?.photoUrl ?? null}
        editLabel={role === 'tutor' ? 'Edytuj profil' : 'Edytuj dane'}
        onPress={() => router.push(role === 'tutor' ? '/profil' : '/dane')}
      />

      <MenuSection title={`Moje ${BRAND_NAME}`} items={mine} />
      <MenuSection title="Na stronie" items={web} />
      <MenuSection title="Ustawienia" items={settings} />
      <MenuSection title="Pomoc i zasady" items={help} />
      <MenuSection items={[{ icon: { ios: 'rectangle.portrait.and.arrow.right', md: 'logout' }, title: 'Wyloguj', onPress: signOut, destructive: true }]} />

      <AppText variant="muted" style={{ textAlign: 'center', color: c.textMuted }}>
        Wersja {Constants.expoConfig?.version ?? '1.0.0'}
      </AppText>
    </Screen>
  );
}

/** Dzwonek jak w Fiverrze: lista powiadomień, czerwona kropka z liczbą nieprzeczytanych. */
function Bell({ unread }: { unread: number }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push('/powiadomienia')}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Powiadomienia, nowe: ${unread}` : 'Powiadomienia'}
      hitSlop={8}
      style={({ pressed }) => [styles.bell, { backgroundColor: c.muted }, pressed && { opacity: 0.7 }]}
    >
      <Icon name={{ ios: 'bell', md: 'notifications' }} size={20} color={c.text} />
      {unread > 0 && (
        <View style={[styles.badge, { backgroundColor: c.destructive }]}>
          <AppText style={styles.badgeText}>{unread > 9 ? '9+' : unread}</AppText>
        </View>
      )}
    </Pressable>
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
        <Icon name={{ ios: 'pencil', md: 'edit' }} size={16} color={c.text} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700', lineHeight: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  edit: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
