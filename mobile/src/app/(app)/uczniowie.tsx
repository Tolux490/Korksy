import type { TutorStudentsData } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { AppText, Badge, Button, Card, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiDelete, apiPost, errorMessage, useApi } from '@/lib/api';
import { isoToLocal, lessonsCount, shortDateTime } from '@/lib/dates';

/** Uczniowie korepetytora (jak /tutor/uczniowie) i zaproszenia dla własnych uczniów (niższa prowizja). */
export default function StudentsScreen() {
  const c = useColors();
  const { data, error, refreshing, reload } = useApi<TutorStudentsData>('/api/v1/tutor/students');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  async function invite() {
    setBusy(true);
    try {
      const res = await apiPost<{ message: string; url: string }>('/api/v1/tutor/students', { label });
      setLabel('');
      reload();
      await Share.share({ message: `Zapraszam na lekcje w Korkach: ${res.url}` });
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {data.students.length === 0 && (
        <Card>
          <AppText variant="muted">Nie masz jeszcze uczniów. Pojawią się po pierwszej rezerwacji albo po przyjęciu zaproszenia.</AppText>
        </Card>
      )}
      {data.students.length > 0 && (
        <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
          {data.students.map((s, i) => {
            const next = s.nextLesson ? isoToLocal(s.nextLesson) : null;
            return (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: '/uczen/[id]', params: { id: s.id } })}
                style={({ pressed }) => [styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.7 }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.row}>
                    <AppText style={{ fontWeight: '600' }}>{s.firstName}</AppText>
                    {s.source === 'own' && <Badge label="własny" tone="outline" />}
                  </View>
                  <AppText variant="muted">
                    {s.level} · {lessonsCount(s.lessons)}
                    {s.packageLeft !== null ? ` · pakiet: zostało ${s.packageLeft}` : ''}
                  </AppText>
                  {next && <AppText variant="small">Następna: {shortDateTime(next.date, next.time)}</AppText>}
                </View>
                <AppText variant="muted">›</AppText>
              </Pressable>
            );
          })}
        </View>
      )}

      <Card>
        <AppText variant="heading">Zaproś własnego ucznia</AppText>
        <AppText variant="muted">Uczniowie z Twojego zaproszenia płacą przez aplikację, a Ty płacisz niższą prowizję niż za uczniów z wyszukiwarki.</AppText>
        <Field label="Dla kogo (opcjonalnie, tylko dla Ciebie)" value={label} onChangeText={setLabel} placeholder="np. Ola, 2 klasa" />
        <Button title="Utwórz i wyślij link" loading={busy} onPress={invite} />
        {data.invites.map((inv) => (
          <View key={inv.id} style={[styles.invite, { borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <AppText variant="small">{inv.label || inv.code}</AppText>
              <AppText variant="muted">{inv.usedAt ? 'przyjęte' : 'czeka'}</AppText>
            </View>
            {!inv.usedAt && (
              <>
                <Button size="sm" variant="outline" title="Wyślij" onPress={() => Share.share({ message: `Zapraszam na lekcje w Korkach: ${inv.url}` })} />
                <Button size="sm" variant="ghost" title="Usuń" onPress={async () => { await apiDelete('/api/v1/tutor/students', { inviteId: inv.id }); reload(); }} />
              </>
            )}
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  invite: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.sm },
});
