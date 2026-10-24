import type { WeekData } from '@korki/api-types';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText, Badge, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { addDays, dayOfMonth, lessonsCount, localToday, longDate } from '@/lib/dates';

const monthOf = (date: string) => longDate(date).split(' ').slice(2).join(' ');

/** "28 września – 4 października" albo "5–11 października" */
function weekRange(first: string, last: string) {
  return monthOf(first) === monthOf(last)
    ? `${dayOfMonth(first)}–${dayOfMonth(last)} ${monthOf(last)}`
    : `${dayOfMonth(first)} ${monthOf(first)} – ${dayOfMonth(last)} ${monthOf(last)}`;
}

/** Tydzień korepetytora (jak /tutor/kalendarz na stronie): lekcje dzień po dniu, stuknięcie otwiera lekcję. */
export default function WeekScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ data?: string }>();
  const [date, setDate] = useState(params.data ?? localToday());
  const { data, error, refreshing, reload } = useApi<WeekData>(`/api/v1/tutor/week/${date}`);
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;
  const first = data.days[0].date;
  const last = data.days[6].date;
  const today = localToday();
  const total = data.days.reduce((s, d) => s + d.lessons.length, 0);

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={styles.header}>
        <Button size="sm" variant="outline" title="‹" accessibilityLabel="Poprzedni tydzień" onPress={() => setDate(addDays(first, -7))} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="heading">{weekRange(first, last)}</AppText>
          <AppText variant="muted">{total === 0 ? 'Brak lekcji' : lessonsCount(total)}</AppText>
        </View>
        <Button size="sm" variant="outline" title="›" accessibilityLabel="Następny tydzień" onPress={() => setDate(addDays(first, 7))} />
      </View>

      {data.days.map((d) => (
        // stuknięcie w dzień: plan tego dnia (oś czasu na zakładce Dziś)
        <Pressable
          key={d.date}
          accessibilityRole="button"
          accessibilityLabel={`Plan dnia: ${longDate(d.date)}`}
          onPress={() => router.dismissTo({ pathname: '/', params: { dzien: d.date, t: String(Date.now()) } })}
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          <Card style={d.date === today ? { borderColor: c.primary } : undefined}>
            <View style={styles.dayHeader}>
              <AppText style={{ fontWeight: '600', flex: 1 }}>
                {longDate(d.date)}
                {d.date === today ? '  · dziś' : ''}
              </AppText>
              <Icon name={{ ios: 'chevron.right', md: 'chevron_right' }} size={14} color={c.textMuted} />
            </View>
            {d.lessons.length === 0 && <AppText variant="muted">Brak lekcji</AppText>}
            {d.lessons.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.id } })}
                style={({ pressed }) => [styles.lesson, { backgroundColor: c.muted, opacity: pressed ? 0.7 : 1 }]}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="small" style={{ fontWeight: '600' }}>
                    {l.start}–{l.end} · {l.studentName}
                  </AppText>
                  <AppText variant="muted">
                    {l.subject} · {l.mode === 'online' ? 'online' : l.mode === 'at_tutor' ? 'u Ciebie' : 'u ucznia'}
                  </AppText>
                </View>
                <Badge label={l.statusLabel} tone={l.statusTone} />
              </Pressable>
            ))}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderRadius: 10, padding: Spacing.md },
});
