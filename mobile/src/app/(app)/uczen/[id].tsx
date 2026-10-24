import type { TutorStudentDetail } from '@korki/api-types';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { StandingForm } from '@/components/standing-form';
import { AppText, Badge, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { shortDateTime } from '@/lib/dates';

/** Karta ucznia: poziom, cele, uwagi rodzica i historia lekcji z notatkami (jak /tutor/uczniowie/[id]). */
export default function StudentScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: s, error, refreshing, reload } = useApi<TutorStudentDetail>(`/api/v1/tutor/students/${id}`);
  const [proposing, setProposing] = useState(false);
  if (error && !s) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!s) return <Loading />;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Stack.Screen options={{ title: s.firstName }} />
      <Card>
        <View style={styles.row}>
          <AppText variant="heading">{s.firstName}</AppText>
          {s.source === 'own' && <Badge label="własny uczeń" tone="outline" />}
        </View>
        <AppText variant="muted">{s.level}</AppText>
        {s.goals && <AppText variant="small">Cele: {s.goals}</AppText>}
        {s.notes && <AppText variant="small">Uwagi rodzica: {s.notes}</AppText>}
      </Card>

      {proposing ? (
        <StandingForm studentId={s.id} studentName={s.firstName} onDone={() => setProposing(false)} />
      ) : (
        <Button variant="outline" title="Ustal stały termin (co tydzień)" onPress={() => setProposing(true)} />
      )}
      <Button size="sm" variant="ghost" title="Stałe terminy" onPress={() => router.push('/stale-terminy')} />

      <AppText variant="heading">Lekcje</AppText>
      {s.lessons.length === 0 && <AppText variant="muted">Brak lekcji.</AppText>}
      {s.lessons.map((l) => (
        <Pressable key={l.id} onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.id } })}>
          <Card>
            <View style={styles.row}>
              <AppText style={{ flex: 1, fontWeight: '600' }}>{shortDateTime(l.date, l.start)}</AppText>
              <Badge label={l.statusLabel} tone={l.statusTone} />
            </View>
            <AppText variant="small">{l.subject}</AppText>
            {l.note?.topic && <AppText variant="small">Temat: {l.note.topic}</AppText>}
            {l.note?.homework && <AppText variant="small">Praca domowa: {l.note.homework}</AppText>}
            {l.note?.progress && <AppText variant="muted">Postęp: {l.note.progress}/5</AppText>}
            {l.privateNote && (
              <View style={[styles.private, { backgroundColor: c.muted }]}>
                <AppText variant="muted">Twoja notatka: {l.privateNote}</AppText>
              </View>
            )}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  private: { borderRadius: 8, padding: Spacing.sm },
});
