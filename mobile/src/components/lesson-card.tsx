import type { DayPlanLesson } from '@korki/api-types';
import * as WebBrowser from 'expo-web-browser';
import { Linking, StyleSheet, View } from 'react-native';

import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL } from '@/lib/api';

import { AppText, Badge, Button, Card } from './ui';

/** Szczegóły lekcji w planie dnia: gdzie, z kim, co przerobić. */
export function LessonCard({ lesson: l }: { lesson: DayPlanLesson }) {
  const c = useColors();
  const where =
    l.mode === 'online'
      ? `Online${l.joinOpensLater ? '. Link otworzy się 10 minut przed startem.' : ''}`
      : `${l.mode === 'at_tutor' ? 'U Ciebie' : 'U ucznia'}${l.place ? `: ${l.place}` : ', adres pojawi się po opłaceniu'}`;

  return (
    <Card>
      <View style={styles.row}>
        <AppText variant="heading">
          {l.start}–{l.end}
        </AppText>
        <Badge label={l.statusLabel} tone={l.statusTone} />
      </View>

      <View style={{ gap: 2 }}>
        <AppText style={{ fontWeight: '600' }}>
          {l.subject} · {l.studentName}
        </AppText>
        {l.level && <AppText variant="muted">{l.level}</AppText>}
      </View>

      <View style={{ gap: 6 }}>
        <AppText variant="small">{where}</AppText>
        {l.mapsUrl && <Button size="sm" variant="outline" title="Pokaż na mapie" onPress={() => Linking.openURL(l.mapsUrl!)} />}
      </View>

      {l.prep.length > 0 && (
        <View style={[styles.prep, { backgroundColor: c.muted }]}>
          <AppText style={{ fontWeight: '600' }}>Co przerobić</AppText>
          {l.prep.map((p) => (
            <AppText key={p.label} variant="small">
              <AppText variant="muted">{p.label}: </AppText>
              {p.text}
            </AppText>
          ))}
        </View>
      )}

      <View style={styles.actions}>
        {l.meetingUrl && <Button size="sm" title="Dołącz do lekcji" onPress={() => Linking.openURL(l.meetingUrl!)} />}
        <Button
          size="sm"
          variant={l.meetingUrl ? 'outline' : 'primary'}
          title="Szczegóły i notatka"
          onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/tutor/lekcje/${l.id}`)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  prep: { borderRadius: Radius.md, padding: Spacing.md, gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
