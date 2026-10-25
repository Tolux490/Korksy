import type { DayPlan, TutorProfileData } from '@korki/api-types';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiGet, useApi } from '@/lib/api';
import { addDays, dayOfMonth, lessonsCount, localToday, longDate, weekdayShort } from '@/lib/dates';

import { DayTimeline } from './day-timeline';
import { LessonCard } from './lesson-card';
import { AppText, Button, Card, useTabBarInset } from './ui';

/** Plan dnia korepetytora (GET /api/v1/tutor/day/<data>) — ten sam co na stronie w /tutor/kalendarz/dzien. */
export function TutorToday() {
  const c = useColors();
  const tabInset = useTabBarInset();
  const [date, setDate] = useState(localToday);
  // dzień wybrany w widoku tygodnia (t: żeby ten sam dzień wybrany drugi raz też zadziałał)
  const picked = useLocalSearchParams<{ dzien?: string; t?: string }>();
  const [pickedKey, setPickedKey] = useState('');
  const key = `${picked.dzien ?? ''}|${picked.t ?? ''}`;
  if (picked.dzien && key !== pickedKey) {
    setPickedKey(key);
    setDate(picked.dzien);
  }
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardY = useRef(new Map<string, number>());
  const listY = useRef(0);

  const load = useCallback(async (d: string) => {
    try {
      const next = await apiGet<DayPlan>(`/api/v1/tutor/day/${d}`);
      setPlan(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się wczytać planu.');
    }
  }, []);

  // zmiana dnia: wczytaj plan; odpowiedź dla dnia, z którego już wyszliśmy, ignorujemy
  useEffect(() => {
    let current = true;
    apiGet<DayPlan>(`/api/v1/tutor/day/${date}`)
      .then((next) => {
        if (!current) return;
        setPlan(next);
        setError(null);
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e.message : 'Nie udało się wczytać planu.');
      });
    return () => {
      current = false;
    };
  }, [date]);

  const shown = plan?.date === date ? plan : null;
  const today = plan?.today ?? localToday();

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: c.background }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: 48 + tabInset }]}
        scrollIndicatorInsets={{ bottom: tabInset }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(date);
              setRefreshing(false);
            }}
          />
        }
      >
        <ProfileChecklist />
        <View style={styles.header}>
          <Button size="sm" variant="outline" title="‹" accessibilityLabel="Poprzedni dzień" onPress={() => setDate(addDays(date, -1))} />
          <View style={styles.headerText}>
            <AppText variant="heading" style={styles.capitalize}>
              {longDate(date)}
            </AppText>
            <AppText variant="muted">
              {shown ? (shown.lessons.length ? lessonsCount(shown.lessons.length) : 'Brak lekcji') : ' '}
              {shown?.isVacation ? ' · urlop' : ''}
            </AppText>
          </View>
          <Button size="sm" variant="outline" title="›" accessibilityLabel="Następny dzień" onPress={() => setDate(addDays(date, 1))} />
        </View>

        {/* pasek tygodnia: kropka = są lekcje */}
        <View style={styles.week}>
          {(plan?.week ?? []).map((d) => {
            const selected = d.date === date;
            return (
              <Pressable
                key={d.date}
                onPress={() => setDate(d.date)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.weekDay, selected && { backgroundColor: c.primary }]}
              >
                <AppText variant="label" style={selected ? { color: c.primaryText } : d.date === today ? { color: c.text, fontWeight: '700' } : undefined}>
                  {weekdayShort(d.date)}
                </AppText>
                <AppText variant="heading" style={selected ? { color: c.primaryText } : undefined}>
                  {dayOfMonth(d.date)}
                </AppText>
                <View style={[styles.dot, { backgroundColor: d.hasLessons ? (selected ? c.primaryText : c.primary) : 'transparent' }]} />
              </Pressable>
            );
          })}
        </View>
        <View style={styles.links}>
          {date !== today && <Button size="sm" variant="ghost" title="Wróć do dziś" onPress={() => setDate(today)} />}
          <Button size="sm" variant="outline" title="Cały tydzień" onPress={() => router.push({ pathname: '/tydzien', params: { data: date } })} />
        </View>

        {error && (
          <Card>
            <AppText>{error}</AppText>
            <Button size="sm" variant="outline" title="Spróbuj ponownie" onPress={() => load(date)} />
          </Card>
        )}

        {shown && (
          <>
            <DayTimeline
              plan={shown}
              onLessonPress={(l) => {
                const y = cardY.current.get(l.id);
                if (y !== undefined) scrollRef.current?.scrollTo({ y: listY.current + y - Spacing.md, animated: true });
              }}
            />

            <View style={{ gap: Spacing.md }} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
              {shown.lessons.length === 0 && (
                <Card>
                  <AppText variant="muted">
                    {shown.isVacation
                      ? 'Masz tego dnia urlop.'
                      : shown.available.length
                        ? 'Nikt jeszcze nie zarezerwował lekcji na ten dzień.'
                        : 'Tego dnia nie przyjmujesz rezerwacji.'}
                  </AppText>
                </Card>
              )}
              {shown.lessons.map((l) => (
                <View key={l.id} onLayout={(e) => cardY.current.set(l.id, e.nativeEvent.layout.y)}>
                  <LessonCard lesson={l} />
                </View>
              ))}
              {shown.other.length > 0 && (
                <Card>
                  <AppText variant="muted">Odwołane i nieopłacone</AppText>
                  {shown.other.map((o) => (
                    <View key={o.id} style={styles.otherRow}>
                      <AppText variant="small" style={styles.strike}>
                        {o.start} · {o.studentName}
                      </AppText>
                      <AppText variant="muted">{o.statusLabel}</AppText>
                    </View>
                  ))}
                </Card>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 48 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  headerText: { flex: 1, alignItems: 'center' },
  capitalize: { textAlign: 'center' },
  week: { flexDirection: 'row', gap: 4 },
  weekDay: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: Radius.md, gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.sm },
  otherRow: { flexDirection: 'row', justifyContent: 'space-between' },
  strike: { textDecorationLine: 'line-through' },
});

/** Nowy korepetytor: co jeszcze brakuje do publikacji profilu (znika, gdy profil jest widoczny w wyszukiwarce). */
function ProfileChecklist() {
  const c = useColors();
  const { data } = useApi<TutorProfileData>('/api/v1/tutor/profile');
  if (!data || data.status === 'active') return null;
  return (
    <Card style={{ borderColor: c.primary }}>
      <AppText variant="heading">Dokończ profil, żeby rodzice Cię znaleźli</AppText>
      {data.progress.missing.length > 0 ? (
        data.progress.missing.map((m) => (
          <AppText key={m} variant="small">
            • {m}
          </AppText>
        ))
      ) : (
        <AppText variant="muted">Wszystko gotowe. Zostało opublikować profil.</AppText>
      )}
      <Button title={data.progress.missing.length ? 'Uzupełnij profil' : 'Opublikuj profil'} onPress={() => router.push('/profil')} />
    </Card>
  );
}
