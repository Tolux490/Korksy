import type { SubjectItem, TutorCard } from '@korki/api-types';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { TutorListCard } from '@/components/tutor-card';
import { AppText, Button, Chip, ErrorBox, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiGet, errorMessage, useApi } from '@/lib/api';
import { permissionDenied } from '@/lib/permissions';
import { useSession } from '@/lib/session';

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
  const { user } = useSession();
  const payer = user?.role === 'parent' || user?.role === 'adult_student';
  const [subject, setSubject] = useState<string>('');
  const [mode, setMode] = useState<string>('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [level, setLevel] = useState('');
  const [city, setCity] = useState('');
  const [maxPrice, setMaxPrice] = useState(0);
  const [verified, setVerified] = useState(false);
  const [trial, setTrial] = useState(false);
  const [sort, setSort] = useState('');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  // szukanie po tekście z małym opóźnieniem, żeby nie pytać serwera przy każdej literze
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim().length >= 2 ? text.trim() : ''), 400);
    return () => clearTimeout(t);
  }, [text]);
  const params: Record<string, string> = {};
  if (subject) params.przedmiot = subject;
  if (mode) params.forma = mode;
  if (level) params.poziom = level;
  if (city) params.miasto = city;
  if (maxPrice) params.cena_do = String(maxPrice);
  if (verified) params.zweryfikowany = '1';
  if (trial) params.proba = '1';
  if (q) params.q = q;
  if (near) {
    params.lat = String(near.lat);
    params.lng = String(near.lng);
    params.sort = 'odleglosc';
  } else if (sort) params.sort = sort;
  const query = new URLSearchParams(params).toString();
  const { data, error, refreshing, reload } = useApi<SearchResponse>(`/api/v1/tutors${query ? `?${query}` : ''}`);
  // „Pokaż więcej”: kolejne strony wyników doklejone pod pierwszą (znikają po zmianie filtrów)
  const [more, setMore] = useState<{ query: string; page: number; tutors: TutorCard[] }>({ query: '', page: 1, tutors: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more.query === query ? more : { query, page: 1, tutors: [] };
  const shown = [...(data?.tutors ?? []), ...extra.tutors];

  async function loadMore() {
    setLoadingMore(true);
    try {
      const page = extra.page + 1;
      const next = await apiGet<SearchResponse>(`/api/v1/tutors?${new URLSearchParams({ ...params, strona: String(page) })}`);
      setMore({ query, page, tutors: [...extra.tutors, ...next.tutors] });
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleNear() {
    if (near) return setNear(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return permissionDenied('lokalizacja');
      const position = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      // zaokrąglone do ok. 1 km: wystarczy do sortowania, a nie zdradza dokładnego adresu
      setNear({ lat: Math.round(position.coords.latitude * 100) / 100, lng: Math.round(position.coords.longitude * 100) / 100 });
    } catch {
      Alert.alert('Nie udało się', 'Nie udało się ustalić położenia. Włącz lokalizację w telefonie.');
    } finally {
      setLocating(false);
    }
  }
  const activeFilters = [level, city, maxPrice, verified, trial, sort].filter(Boolean).length;

  return (
    <Screen edges={['top']} refreshing={refreshing} onRefresh={reload}>
      <AppText variant="title">Znajdź korepetytora</AppText>
      <View style={[styles.searchBox, { borderColor: c.border, backgroundColor: c.card }]}>
        <Icon name={{ ios: 'magnifyingglass', md: 'search' }} size={18} color={c.textMuted} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Imię, przedmiot, np. matura"
          placeholderTextColor={c.textMuted}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.searchInput, { color: c.text }]}
          accessibilityLabel="Szukaj korepetytora"
        />
        {text.length > 0 && (
          <Pressable onPress={() => setText('')} hitSlop={10} accessibilityLabel="Wyczyść">
            <Icon name={{ ios: 'xmark.circle.fill', md: 'cancel' }} size={18} color={c.textMuted} />
          </Pressable>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label="Wszystkie" selected={!subject} onPress={() => setSubject('')} />
        {(data?.subjects ?? []).map((s) => (
          <Chip key={s.slug} label={s.name} selected={subject === s.slug} onPress={() => setSubject(s.slug)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {Platform.OS !== 'web' && <Chip label={locating ? 'Szukam…' : 'Najbliżej mnie'} selected={!!near} onPress={toggleNear} disabled={locating} />}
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
                <Chip
                  key={s.value}
                  label={s.label}
                  selected={!near && (sort || 'trafnosc') === s.value}
                  onPress={() => {
                    setNear(null);
                    setSort(s.value === 'trafnosc' ? '' : s.value);
                  }}
                />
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
          {data.total === 0 ? (q ? `Nikogo dla „${q}”. Spróbuj innego słowa albo zmień filtry.` : 'Nikogo nie znaleźliśmy. Zmień filtry.') : `Znaleźliśmy: ${data.total}${near ? ', od najbliższych' : ''}`}
        </AppText>
      )}

      {shown.map((t) => (
        <TutorListCard key={t.slug} tutor={t} showHeart={payer} />
      ))}
      {data && shown.length < data.total && (
        <Button variant="outline" title={`Pokaż więcej (${data.total - shown.length})`} loading={loadingMore} onPress={loadMore} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.md, minHeight: 44 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 8 },
  chips: { gap: Spacing.sm, paddingRight: Spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  filters: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
});
