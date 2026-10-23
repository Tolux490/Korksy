import type { SubjectItem, TutorCard } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, ErrorBox, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { isoToLocal, pln, shortDateTime } from '@/lib/dates';

const MODES = [
  { value: '', label: 'Każda forma' },
  { value: 'online', label: 'Online' },
  { value: 'at_tutor', label: 'U korepetytora' },
  { value: 'at_student', label: 'U ucznia' },
] as const;

const PRICES = [0, 60, 80, 100, 150];

interface SearchResponse {
  total: number;
  subjects: SubjectItem[];
  cities: { slug: string; name: string }[];
  levels: { value: string; label: string }[];
  sorts: { value: string; label: string }[];
  tutors: TutorCard[];
}

/** Wyszukiwarka: te same filtry, parametry i ranking co /szukaj na stronie. */
export default function SearchScreen() {
  const c = useColors();
  const [subject, setSubject] = useState<string>('');
  const [mode, setMode] = useState<string>('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [level, setLevel] = useState('');
  const [city, setCity] = useState('');
  const [maxPrice, setMaxPrice] = useState(0);
  const [verified, setVerified] = useState(false);
  const [trial, setTrial] = useState(false);
  const [sort, setSort] = useState('');
  const params: Record<string, string> = {};
  if (subject) params.przedmiot = subject;
  if (mode) params.forma = mode;
  if (level) params.poziom = level;
  if (city) params.miasto = city;
  if (maxPrice) params.cena_do = String(maxPrice);
  if (verified) params.zweryfikowany = '1';
  if (trial) params.proba = '1';
  if (sort) params.sort = sort;
  const query = new URLSearchParams(params).toString();
  const { data, error, refreshing, reload } = useApi<SearchResponse>(`/api/v1/tutors${query ? `?${query}` : ''}`);
  const activeFilters = [level, city, maxPrice, verified, trial, sort].filter(Boolean).length;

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

      <Button
        size="sm"
        variant="outline"
        title={filtersOpen ? 'Ukryj filtry' : activeFilters ? `Filtry (${activeFilters})` : 'Więcej filtrów'}
        onPress={() => setFiltersOpen((o) => !o)}
      />
      {filtersOpen && data && (
        <View style={[styles.filters, { borderColor: c.border, backgroundColor: c.card }]}>
          <AppText variant="label">Poziom</AppText>
          <View style={styles.wrap}>
            <Chip label="Każdy" selected={!level} onPress={() => setLevel('')} />
            {data.levels.map((l) => (
              <Chip key={l.value} label={l.label} selected={level === l.value} onPress={() => setLevel(l.value)} />
            ))}
          </View>
          <AppText variant="label">Miasto (lekcje na miejscu)</AppText>
          <View style={styles.wrap}>
            <Chip label="Każde" selected={!city} onPress={() => setCity('')} />
            {data.cities.map((ct) => (
              <Chip key={ct.slug} label={ct.name} selected={city === ct.slug} onPress={() => setCity(ct.slug)} />
            ))}
          </View>
          <AppText variant="label">Cena za 60 min do</AppText>
          <View style={styles.wrap}>
            {PRICES.map((p) => (
              <Chip key={p} label={p ? `${p} zł` : 'Bez limitu'} selected={maxPrice === p} onPress={() => setMaxPrice(p)} />
            ))}
          </View>
          <View style={styles.wrap}>
            <Chip label="Tylko zweryfikowani" selected={verified} onPress={() => setVerified((v) => !v)} />
            <Chip label="Zniżka na pierwszą lekcję" selected={trial} onPress={() => setTrial((v) => !v)} />
          </View>
          <AppText variant="label">Kolejność</AppText>
          <View style={styles.wrap}>
            {data.sorts
              .filter((s) => s.value !== 'odleglosc')
              .map((s) => (
                <Chip key={s.value} label={s.label} selected={(sort || 'trafnosc') === s.value} onPress={() => setSort(s.value === 'trafnosc' ? '' : s.value)} />
              ))}
          </View>
          {activeFilters > 0 && (
            <Button
              size="sm"
              variant="ghost"
              title="Wyczyść filtry"
              onPress={() => {
                setLevel('');
                setCity('');
                setMaxPrice(0);
                setVerified(false);
                setTrial(false);
                setSort('');
              }}
            />
          )}
        </View>
      )}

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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  filters: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.md, alignItems: 'center' },
  photo: { width: 56, height: 56, borderRadius: 28 },
  initial: { alignItems: 'center', justifyContent: 'center' },
});
