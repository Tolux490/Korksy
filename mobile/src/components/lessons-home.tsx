import type { LessonListItem, StandingItem, TutorCard } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppointmentCard } from '@/components/appointment-card';
import { Icon } from '@/components/icon';
import { WEEKDAY_NAMES } from '@/components/standing-form';
import { SubjectTile, TutorTile } from '@/components/tutor-card';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { useInterests } from '@/lib/interests';
import type { SearchResponse } from '@/lib/search';
import { useSession } from '@/lib/session';

import { AppText, Avatar, ErrorBox, Screen, SectionHeader, UnderlineTabs } from './ui';

const VIEWS = [
  { value: 'upcoming', label: 'Nadchodzące' },
  { value: 'past', label: 'Przeszłe' },
  { value: 'cancelled', label: 'Odwołane' },
] as const;

/** Ile lekcji widać od razu; resztę pokazuje "Pokaż wszystkie". */
const FIRST = 3;

/** Przejście do zakładki Szukaj z wybranym przedmiotem albo z kursorem w polu szukania (t: żeby ten sam wybór działał drugi raz). */
const openSearch = (params: { przedmiot?: string; focus?: string; wszyscy?: string } = {}) =>
  router.navigate({ pathname: '/szukaj', params: { ...params, t: String(Date.now()) } });

/**
 * Ekran główny rodzica i ucznia: szukajka, lekcje (karty jak w Booksy), "Zarezerwuj ponownie",
 * popularne przedmioty i polecani korepetytorzy (jak w Fiverr). Uczeń z kontem dziecka widzi tylko swoje lekcje.
 */
export function LessonsHome() {
  const c = useColors();
  const { user } = useSession();
  const canBook = user?.role === 'parent' || user?.role === 'adult_student';
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('upcoming');
  const [showAll, setShowAll] = useState(false);
  const { data, error, refreshing, reload } = useApi<LessonListItem[]>(`/api/v1/lessons?view=${view}`);
  const { data: standing } = useApi<{ standing: StandingItem[] }>(canBook ? '/api/v1/standing' : null);
  const proposals = (standing?.standing ?? []).filter((s) => s.status === 'proposed' && s.role === 'payer');
  const { data: home, reload: reloadHome } = useApi<{ next: LessonListItem | null; upcomingCount: number; rebook: TutorCard[] }>('/api/v1/home');
  const interests = useInterests(canBook);
  const mine = interests.subjects.filter((s) => interests.selected.includes(s.slug));
  // lista z serwera jest od najpopularniejszych (matematyka, angielski, …)
  const others = interests.subjects.filter((s) => !interests.selected.includes(s.slug));
  const firstName = user?.fullName.split(' ')[0];
  const lessons = data ?? [];
  const shown = showAll ? lessons : lessons.slice(0, FIRST);

  return (
    <Screen
      edges={['top']}
      tabBar
      refreshing={refreshing}
      onRefresh={() => {
        reload();
        reloadHome();
        interests.reload();
      }}
    >
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="title">{firstName ? `Cześć, ${firstName}!` : 'Twoje lekcje'}</AppText>
          {canBook && <AppText variant="muted">Czego dziś się uczymy?</AppText>}
        </View>
        {user && (
          <Pressable onPress={() => router.navigate('/konto')} accessibilityLabel="Konto" hitSlop={8}>
            <Avatar name={user.fullName} size={44} />
          </Pressable>
        )}
      </View>

      {canBook && (
        <Pressable
          onPress={() => openSearch({ focus: '1' })}
          accessibilityRole="search"
          style={({ pressed }) => [styles.search, { backgroundColor: c.muted, opacity: pressed ? 0.8 : 1 }]}
        >
          <Icon name={{ ios: 'magnifyingglass', md: 'search' }} size={18} color={c.textMuted} />
          <Text style={{ color: c.textMuted, fontSize: 16 }}>Przedmiot, imię, np. matura</Text>
        </Pressable>
      )}

      {proposals.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => router.push('/stale-terminy')}
          style={({ pressed }) => [styles.proposal, { borderColor: c.accent, backgroundColor: c.accentSoft, opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon name={{ ios: 'repeat', md: 'event_repeat' }} size={22} color={c.accentInk} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontWeight: '700' }}>Propozycja stałego terminu</AppText>
            <AppText variant="small">
              {p.tutorName}: {WEEKDAY_NAMES[p.weekday - 1]} {p.start}, {p.subject}
            </AppText>
          </View>
          <Icon name={{ ios: 'chevron.right', md: 'chevron_right' }} size={14} color={c.accentInk} />
        </Pressable>
      ))}

      <SectionHeader title="Twoje lekcje" />
      <UnderlineTabs
        items={VIEWS}
        value={view}
        onChange={(v) => {
          setView(v);
          setShowAll(false);
        }}
      />

      {error && <ErrorBox message={error} onRetry={reload} />}

      {data && lessons.length === 0 && (
        <View style={[styles.empty, { borderColor: c.border }]}>
          <Icon name={{ ios: 'calendar.badge.plus', md: 'event_available' }} size={28} color={c.textMuted} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontWeight: '600' }}>{view === 'upcoming' ? 'Brak zaplanowanych lekcji' : 'Nic tu jeszcze nie ma'}</AppText>
            {view === 'upcoming' && canBook && <AppText variant="muted">Wybierz przedmiot poniżej i zarezerwuj pierwszą lekcję.</AppText>}
          </View>
        </View>
      )}

      {shown.map((l, i) => (
        <AppointmentCard key={l.id} lesson={l} highlight={view === 'upcoming' && i === 0} showStudent={user?.role === 'parent'} rebook={canBook && view === 'past'} />
      ))}
      {lessons.length > FIRST && (
        <Pressable onPress={() => setShowAll((s) => !s)} hitSlop={8} style={styles.more}>
          <Text style={{ color: c.accentInk, fontWeight: '600', fontSize: 15 }}>{showAll ? 'Pokaż mniej' : `Pokaż wszystkie (${lessons.length})`}</Text>
        </Pressable>
      )}

      {canBook && home && home.rebook.length > 0 && (
        <>
          <SectionHeader title="Zarezerwuj ponownie" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.carousel}>
            {home.rebook.map((t) => (
              <Pressable
                key={t.slug}
                onPress={() => router.push({ pathname: '/rezerwuj/[slug]', params: { slug: t.slug } })}
                accessibilityLabel={`Zarezerwuj: ${t.name}`}
                style={({ pressed }) => [styles.rebook, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 }]}
              >
                <Avatar name={t.name} uri={t.photoUrl} size={60} />
                <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                  {t.name}
                </AppText>
                <AppText variant="muted" numberOfLines={1}>
                  {t.subjects[0] ?? ''}
                </AppText>
                <Text style={{ color: c.accentInk, fontWeight: '600', fontSize: 13, marginTop: 2 }}>Zarezerwuj</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      {canBook && interests.loaded && mine.length === 0 && (
        <Pressable
          onPress={() => router.push('/przedmioty')}
          style={({ pressed }) => [styles.proposal, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon name={{ ios: 'books.vertical', md: 'library_books' }} size={22} color={c.accentInk} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontWeight: '700' }}>Wybierz swoje przedmioty</AppText>
            <AppText variant="muted">Pokażemy je na początku i polecimy korepetytorów z tych przedmiotów.</AppText>
          </View>
          <Icon name={{ ios: 'chevron.right', md: 'chevron_right' }} size={14} color={c.textMuted} />
        </Pressable>
      )}

      {canBook && mine.length > 0 && (
        <>
          <SectionHeader title="Twoje przedmioty" action="Zmień" onAction={() => router.push('/przedmioty')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.carousel}>
            {mine.map((s) => (
              <SubjectTile key={s.slug} subject={s} onPress={() => openSearch({ przedmiot: s.slug })} />
            ))}
          </ScrollView>
        </>
      )}

      {/* polecani z wybranych przedmiotów (najwyżej dwóch), a bez wyboru: najlepiej oceniani */}
      {canBook && mine.slice(0, 2).map((s) => <TutorRow key={s.slug} title={`Polecani: ${s.name.toLowerCase()}`} subject={s.slug} />)}

      {canBook && others.length > 0 && (
        <>
          <SectionHeader title={mine.length ? 'Inne popularne przedmioty' : 'Popularne przedmioty'} action="Wszystkie" onAction={() => openSearch()} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.carousel}>
            {others.map((s) => (
              <SubjectTile key={s.slug} subject={s} onPress={() => openSearch({ przedmiot: s.slug })} />
            ))}
          </ScrollView>
        </>
      )}

      {canBook && interests.loaded && mine.length === 0 && <TutorRow title="Polecani korepetytorzy" />}
    </Screen>
  );
}

/** Przewijany w bok rząd najlepiej ocenianych korepetytorów (całość albo jeden przedmiot). */
function TutorRow({ title, subject }: { title: string; subject?: string }) {
  const { data } = useApi<SearchResponse>(`/api/v1/tutors?sort=ocena${subject ? `&przedmiot=${subject}` : ''}`);
  if (!data?.tutors.length) return null;
  return (
    <>
      <SectionHeader title={title} action="Zobacz wszystkich" onAction={() => openSearch(subject ? { przedmiot: subject } : { wszyscy: '1' })} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.carousel}>
        {data.tutors.slice(0, 8).map((t) => (
          <TutorTile key={t.slug} tutor={t} showHeart />
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 48 },
  proposal: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: 1, borderRadius: Radius.xl, padding: Spacing.lg },
  empty: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: Radius.xl, padding: Spacing.lg },
  more: { alignSelf: 'center', paddingVertical: Spacing.xs },
  bleed: { marginHorizontal: -Spacing.lg },
  carousel: { gap: Spacing.md, paddingHorizontal: Spacing.lg },
  rebook: { width: 140, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.xl, padding: Spacing.md, gap: 4, alignItems: 'center' },
});
