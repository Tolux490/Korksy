import type { SubjectItem } from '@korki/api-types';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Radius, Spacing, useColors, useHue } from '@/constants/theme';
import { subjectLook } from '@/lib/subjects';

/** Siatka przedmiotów do zaznaczania (rejestracja i "Twoje przedmioty"): ikona w kolorze przedmiotu, zielona ramka po wyborze. */
export function InterestGrid({ subjects, selected, onChange }: { subjects: SubjectItem[]; selected: string[]; onChange: (slugs: string[]) => void }) {
  const toggle = (slug: string) => {
    Haptics.selectionAsync().catch(() => {});
    onChange(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  };
  return (
    <View style={styles.grid}>
      {subjects.map((s) => (
        <InterestTile key={s.slug} subject={s} on={selected.includes(s.slug)} onPress={() => toggle(s.slug)} />
      ))}
    </View>
  );
}

function InterestTile({ subject, on, onPress }: { subject: SubjectItem; on: boolean; onPress: () => void }) {
  const c = useColors();
  const look = subjectLook(subject.slug);
  const hue = useHue(look.hue);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={subject.name}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: c.card, borderColor: on ? c.accent : c.border, borderWidth: on ? 2 : StyleSheet.hairlineWidth, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: hue.bg }]}>
        <Icon name={look.icon} size={20} color={hue.fg} />
      </View>
      <Text style={[styles.name, { color: c.text }]} numberOfLines={2}>
        {subject.name}
      </Text>
      {on && (
        <View style={styles.check}>
          <Icon name={{ ios: 'checkmark.circle.fill', md: 'check_circle' }} size={20} color={c.accent} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  tile: { width: '48.5%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.lg, padding: Spacing.md, minHeight: 62 },
  icon: { width: 36, height: 36, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 15, fontWeight: '600' },
  check: { position: 'absolute', top: 6, right: 6 },
});
