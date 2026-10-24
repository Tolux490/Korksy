import type { LessonListItem, StandingItem, TutorCard } from '@korki/api-types';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { WEEKDAY_NAMES } from '@/components/standing-form';

import { Radius, Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { shortDateTime } from '@/lib/dates';
import { useSession } from '@/lib/session';

import { AppText, Badge, Button, Card, Chip, ErrorBox, Screen } from './ui';

const canBookRole = (role?: string) => role === 'parent' || role === 'adult_student';

const VIEWS = [
  { value: 'upcoming', label: 'Nadchodzące' },
  { value: 'past', label: 'Przeszłe' },
  { value: 'cancelled', label: 'Odwołane' },
] as const;

/** "Moje lekcje" rodzica i ucznia: zakładki jak na stronie (/panel), stuknięcie otwiera lekcję. */
export function LessonsHome() {
  const c = useColors();
  const { user } = useSession();
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('upcoming');
  const { data, error, refreshing, reload } = useApi<LessonListItem[]>(`/api/v1/lessons?view=${view}`);
  const { data: standing } = useApi<{ standing: StandingItem[] }>(canBookRole(user?.role) ? '/api/v1/standing' : null);
  const proposals = (standing?.standing ?? []).filter((s) => s.status === 'proposed' && s.role === 'payer');
  const { data: home, reload: reloadHome } = useApi<{ next: LessonListItem | null; upcomingCount: number; rebook: TutorCard[] }>('/api/v1/home');
  const canBook = user?.role === 'parent' || user?.role === 'adult_student';
  const firstName = user?.fullName.split(' ')[0];

  return (
    <Screen
      edges={['top']}
      refreshing={refreshing}
      onRefresh={() => {
        reload();
        reloadHome();
      }}
    >
      <AppText variant="title">{firstName ? `Cześć, ${firstName}!` : 'Twoje lekcje'}</AppText>

      {proposals.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => router.push('/stale-terminy')}
          style={({ pressed }) => [styles.item, { borderColor: c.primary, backgroundColor: c.card, opacity: pressed ? 0.8 : 1 }]}
        >
          <AppText style={{ fontWeight: '600' }}>Propozycja stałego terminu</AppText>
          <AppText variant="small">
            {p.tutorName}: {WEEKDAY_NAMES[p.weekday - 1]} {p.start}, {p.subject}
          </AppText>
          <AppText variant="muted">Stuknij, żeby potwierdzić albo odrzucić ›</AppText>
        </Pressable>
      ))}

      {home?.next && <NextLesson lesson={home.next} showStudent={user?.role === 'parent'} />}

      {canBook && home && home.rebook.length > 0 && (
        <View style={{ gap: Spacing.sm }}>
          <AppText variant="heading">Zarezerwuj ponownie</AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.sm, paddingRight: Spacing.lg }}>
            {home.rebook.map((t) => (
              <Pressable
                key={t.slug}
                onPress={() => router.push({ pathname: '/rezerwuj/[slug]', params: { slug: t.slug } })}
                accessibilityLabel={`Zarezerwuj: ${t.name}`}
                style={({ pressed }) => [styles.tutor, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.8 : 1 }]}
              >
                {t.photoUrl ? (
                  <Image source={{ uri: t.photoUrl }} style={styles.tutorPhoto} contentFit="cover" />
                ) : (
                  <View style={[styles.tutorPhoto, { backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }]}>
                    <AppText variant="heading">{t.name.charAt(0)}</AppText>
                  </View>
                )}
                <AppText style={{ fontWeight: '600' }} numberOfLines={1}>
                  {t.name}
                </AppText>
                <AppText variant="muted" numberOfLines={1}>
                  {t.subjects[0] ?? ''}
                </AppText>
                {t.saved && <Icon name={{ ios: 'heart.fill', md: 'favorite' }} size={14} color={c.destructive} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <AppText variant="heading">Twoje lekcje</AppText>
      <View style={styles.row}>
        {VIEWS.map((v) => (
          <Chip key={v.value} label={v.label} selected={view === v.value} onPress={() => setView(v.value)} />
        ))}
      </View>

      {error && <ErrorBox message={error} onRetry={reload} />}

      {data && data.length === 0 && (
        <Card>
          <AppText variant="heading">{view === 'upcoming' ? 'Brak zaplanowanych lekcji' : 'Nic tu jeszcze nie ma'}</AppText>
          {view === 'upcoming' && canBook && (
            <>
              <AppText variant="muted">Znajdź korepetytora, wybierz termin i zapłać BLIK-iem albo kartą.</AppText>
              <Button title="Szukaj korepetytora" onPress={() => router.push('/szukaj')} />
            </>
          )}
        </Card>
      )}

      {data?.map((l) => (
        <Pressable
          key={l.id}
          onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.id } })}
          style={({ pressed }) => [styles.item, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.8 : 1 }]}
        >
          <View style={styles.itemTop}>
            <AppText style={{ fontWeight: '600', flex: 1 }}>{shortDateTime(l.date, l.start)}</AppText>
            <Badge label={l.statusLabel} tone={l.statusTone} />
          </View>
          <AppText variant="small">
            {l.subject} · {l.partnerName}
            {user?.role === 'parent' ? ` · ${l.studentName}` : ''}
          </AppText>
          <AppText variant="muted">{l.mode === 'online' ? 'Online' : l.mode === 'at_tutor' ? 'U korepetytora' : 'U ucznia'}</AppText>
        </Pressable>
      ))}
    </Screen>
  );
}

/** Duża karta najbliższej lekcji: kiedy, co, z kim; stuknięcie otwiera szczegóły (czat, odwołanie, link online). */
function NextLesson({ lesson: l, showStudent }: { lesson: LessonListItem; showStudent: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.id } })}
      style={({ pressed }) => [styles.next, { backgroundColor: c.primary, opacity: pressed ? 0.9 : 1 }]}
    >
      <AppText variant="small" style={{ color: c.primaryText, opacity: 0.8 }}>
        Najbliższa lekcja
      </AppText>
      <AppText variant="title" style={{ color: c.primaryText, fontSize: 24 }}>
        {shortDateTime(l.date, l.start)}
      </AppText>
      <AppText style={{ color: c.primaryText }}>
        {l.subject} z {l.partnerName}
        {showStudent ? ` · ${l.studentName}` : ''}
      </AppText>
      <View style={styles.nextFooter}>
        <AppText variant="small" style={{ color: c.primaryText, opacity: 0.8, flex: 1 }}>
          {l.mode === 'online' ? 'Online, link 10 min przed lekcją' : l.mode === 'at_tutor' ? 'U korepetytora' : 'U ucznia'}
        </AppText>
        <AppText style={{ color: c.primaryText, fontWeight: '600' }}>Szczegóły ›</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  next: { borderRadius: Radius.lg, padding: Spacing.lg, gap: 4 },
  nextFooter: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.sm },
  tutor: { width: 132, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.md, gap: 4, alignItems: 'center' },
  tutorPhoto: { width: 56, height: 56, borderRadius: 28, marginBottom: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  item: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: 4 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
