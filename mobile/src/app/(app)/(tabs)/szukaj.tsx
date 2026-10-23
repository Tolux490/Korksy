import type { SubjectItem, TutorCard } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Chip, ErrorBox, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { isoToLocal, pln, shortDateTime } from '@/lib/dates';

const MODES = [
  { value: '', label: 'Każda forma' },
  { value: 'online', label: 'Online' },
  { value: 'at_tutor', label: 'U korepetytora' },
  { value: 'at_student', label: 'U ucznia' },
] as const;

/** Wyszukiwarka: przedmiot i forma (te same filtry i ranking co /szukaj na stronie). */
export default function SearchScreen() {
  const c = useColors();
  const [subject, setSubject] = useState<string>('');
  const [mode, setMode] = useState<string>('');
  const query = new URLSearchParams({ ...(subject ? { przedmiot: subject } : {}), ...(mode ? { forma: mode } : {}) }).toString();
  const { data, error, refreshing, reload } = useApi<{ total: number; subjects: SubjectItem[]; tutors: TutorCard[] }>(
    `/api/v1/tutors${query ? `?${query}` : ''}`,
  );

  return (
    <Screen edges={['top']} refreshing={refreshing} onRefresh={reload}>
      <AppText variant="title">Znajdź korepetytora</AppText>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label="Wszystkie" selected={!subject} onPress={() => setSubject('')} />
        {(data?.subjects ?? []).map((s) => (
          <Chip key={s.slug} label={s.name} selected={subject === s.slug} onPress={() => setSubject(s.slug)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {MODES.map((m) => (
          <Chip key={m.value} label={m.label} selected={mode === m.value} onPress={() => setMode(m.value)} />
        ))}
      </ScrollView>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <AppText variant="muted">
          {data.total === 0 ? 'Nikogo nie znaleźliśmy. Zmień filtry.' : `Znaleźliśmy: ${data.total}`}
        </AppText>
      )}

      {data?.tutors.map((t) => {
        const next = t.nextSlot ? isoToLocal(t.nextSlot) : null;
        return (
          <Pressable
            key={t.slug}
            onPress={() => router.push({ pathname: '/korepetytor/[slug]', params: { slug: t.slug } })}
            style={({ pressed }) => [styles.card, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={styles.row}>
              {t.photoUrl ? (
                <Image source={{ uri: t.photoUrl }} style={styles.photo} />
              ) : (
                <View style={[styles.photo, styles.initial, { backgroundColor: c.muted }]}>
                  <AppText variant="heading">{t.name.charAt(0)}</AppText>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading">
                  {t.name}
                  {t.verified ? '  ✓' : ''}
                </AppText>
                <AppText variant="muted" numberOfLines={1}>
                  {t.subjects.join(', ')}
                </AppText>
                <AppText variant="small">
                  {t.rating ? `★ ${t.rating.toFixed(1)} (${t.ratingCount})` : 'Nowy'}
                  {t.priceFrom ? ` · od ${pln(t.priceFrom)} / 60 min` : ''}
                </AppText>
              </View>
            </View>
            <AppText variant="muted">
              {[t.city, t.district].filter(Boolean).join(', ')}
              {next ? ` · najbliższy termin: ${shortDateTime(next.date, next.time)}` : ''}
            </AppText>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: Spacing.sm, paddingRight: Spacing.lg },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.md, alignItems: 'center' },
  photo: { width: 56, height: 56, borderRadius: 28 },
  initial: { alignItems: 'center', justifyContent: 'center' },
});
