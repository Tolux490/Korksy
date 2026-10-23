import type { LessonListItem } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { shortDateTime } from '@/lib/dates';
import { useSession } from '@/lib/session';

import { AppText, Badge, Button, Card, Chip, ErrorBox, Screen } from './ui';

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
  const canBook = user?.role === 'parent' || user?.role === 'adult_student';
  const firstName = user?.fullName.split(' ')[0];

  return (
    <Screen edges={['top']} refreshing={refreshing} onRefresh={reload}>
      <AppText variant="title">{firstName ? `Cześć, ${firstName}!` : 'Twoje lekcje'}</AppText>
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  item: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: 4 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
