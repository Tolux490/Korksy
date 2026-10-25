import type { TutorCard } from '@korki/api-types';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { CategoryList, TutorListCard } from '@/components/tutor-card';
import { AppText, Button, Chip, ErrorBox, Screen, SectionHeader, UnderlineTabs } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiGet, errorMessage, useApi } from '@/lib/api';
import { addDays, localToday, weekdayShort } from '@/lib/dates';
import { interestsFirst, useInterests } from '@/lib/interests';
import { permissionDenied } from '@/lib/permissions';
import type { SearchResponse } from '@/lib/search';
import { useSession } from '@/lib/session';

const MODES = [
  { value: 'online', label: 'Online', icon: { ios: 'video', md: 'videocam' } },
  { value: 'at_tutor', label: 'U korepetytora', icon: { ios: 'house', md: 'home' } },
  { value: 'at_student', label: 'U ucznia', icon: { ios: 'figure.walk', md: 'directions_walk' } },
] as const satisfies readonly { value: string; label: string; icon: IconName }[];

const PRICES = [0, 60, 80, 100, 150];
/** Godziny startu w filtrze "Kiedy?" (7:00–21:00). */
const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
/** Dziś i kolejne 13 dni. */
const NEXT_DAYS = () => Array.from({ length: 14 }, (_, i) => addDays(localToday(), i));

/** "Dziś", "Jutro", "Śr 29.10" */
function dayLabel(date: string): string {
  const today = localToday();
  if (date === today) return 'Dziś';
  if (date === addDays(today, 1)) return 'Jutro';
  return `${weekdayShort(date)} ${date.slice(8)}.${date.slice(5, 7)}`;
}

/** 1 korepetytor, 3 korepetytorzy, 21 korepetytorów */
function tutorsCount(n: number): string {
  if (n === 1) return '1 korepetytor';
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${few ? 'korepetytorzy' : 'korepetytorów'}`;
}

/** Szybki filtr w poziomym pasku (z ikoną), np. "Najbliżej mnie", "Online". */
function QuickChip({ label, icon, selected, onPress, disabled }: { label: string; icon: IconName; selected?: boolean; onPress: () => void; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.quick,
        { backgroundColor: selected ? c.text : c.muted, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      <Icon name={icon} size={15} color={selected ? c.background : c.text} />
      <Text style={[styles.quickText, { color: selected ? c.background : c.text }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Wyszukiwarka: na start lista przedmiotów (jak kategorie w Fiverr), po wyborze albo wpisaniu tekstu wyniki
 * z zakładkami przedmiotów (jak w Booksy). Te same filtry, parametry i ranking co /szukaj na stronie.
 */
export default function SearchScreen() {
  const c = useColors();
  const { user } = useSession();
  const payer = user?.role === 'parent' || user?.role === 'adult_student';
  const params = useLocalSearchParams<{ przedmiot?: string; wszyscy?: string; focus?: string; t?: string }>();
  const [subject, setSubject] = useState<string>(params.przedmiot ?? '');
  // tryb wyników (a nie listy przedmiotów), także gdy nic nie wybrano ("Zobacz wszystkich")
  const [results, setResults] = useState(!!params.przedmiot || params.wszyscy === '1');
  const [seenT, setSeenT] = useState(params.t);
  // przejście z ekranu głównego (popularny przedmiot, "Zobacz wszystkich") ustawia wybór od nowa
  if (params.t !== seenT) {
    setSeenT(params.t);
    if (params.przedmiot || params.wszyscy === '1') {
      setSubject(params.przedmiot ?? '');
      setResults(true);
    }
  }
  const inputRef = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (params.focus === '1') inputRef.current?.focus();
  }, [params.focus, params.t]);

  const [mode, setMode] = useState<string>('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [level, setLevel] = useState('');
  const [city, setCity] = useState('');
  const [maxPrice, setMaxPrice] = useState(0);
  const [verified, setVerified] = useState(false);
  const [trial, setTrial] = useState(false);
  const [sort, setSort] = useState('');
  // "Kiedy?": konkretny dzień i godzina startu; wyniki tylko z wolnym terminem
  const [day, setDay] = useState('');
  const [hour, setHour] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  // szukanie po tekście z małym opóźnieniem, żeby nie pytać serwera przy każdej literze
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim().length >= 2 ? text.trim() : ''), 400);
    return () => clearTimeout(t);
  }, [text]);
  const query: Record<string, string> = {};
  if (subject) query.przedmiot = subject;
  if (mode) query.forma = mode;
  if (level) query.poziom = level;
  if (city) query.miasto = city;
  if (maxPrice) query.cena_do = String(maxPrice);
  if (verified) query.zweryfikowany = '1';
  if (trial) query.proba = '1';
  if (q) query.q = q;
  if (day) {
    query.data = day;
    if (hour !== null) query.godzina = String(hour);
  }
  if (near) {
    query.lat = String(near.lat);
    query.lng = String(near.lng);
    query.sort = 'odleglosc';
  } else if (sort) query.sort = sort;
  const queryString = new URLSearchParams(query).toString();
  const { data, error, refreshing, reload } = useApi<SearchResponse>(`/api/v1/tutors${queryString ? `?${queryString}` : ''}`);
  // „Pokaż więcej”: kolejne strony wyników doklejone pod pierwszą (znikają po zmianie filtrów)
  const [more, setMore] = useState<{ query: string; page: number; tutors: TutorCard[] }>({ query: '', page: 1, tutors: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more.query === queryString ? more : { query: queryString, page: 1, tutors: [] };
  const shown = [...(data?.tutors ?? []), ...extra.tutors];
  const activeFilters = [level, city, maxPrice, verified, trial, sort, day].filter(Boolean).length;
  const when = day ? `${dayLabel(day)}${hour !== null ? `, ${hour}:00` : ''}` : '';
  const interests = useInterests(payer);
  const subjects = interestsFirst(data?.subjects ?? [], interests.selected);
  const mine = subjects.filter((s) => interests.selected.includes(s.slug));
  const others = subjects.filter((s) => !interests.selected.includes(s.slug));
  const browsing = !results && !subject && !q && !near && !mode && activeFilters === 0;

  async function loadMore() {
    setLoadingMore(true);
    try {
      const page = extra.page + 1;
      const next = await apiGet<SearchResponse>(`/api/v1/tutors?${new URLSearchParams({ ...query, strona: String(page) })}`);
      setMore({ query: queryString, page, tutors: [...extra.tutors, ...next.tutors] });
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

  function clearFilters() {
    setLevel('');
    setCity('');
    setMaxPrice(0);
    setVerified(false);
    setTrial(false);
    setSort('');
    setDay('');
    setHour(null);
  }

  function backToCategories() {
    clearFilters();
    setSubject('');
    setMode('');
    setNear(null);
    setText('');
    setQ('');
    setResults(false);
  }

  const pickSubject = (slug: string) => {
    setSubject(slug);
    setResults(true);
  };

  return (
    <Screen edges={['top']} tabBar refreshing={refreshing} onRefresh={reload}>
      <AppText variant="title">Szukaj</AppText>
      <View style={[styles.searchBox, { backgroundColor: c.muted }]}>
        <Icon name={{ ios: 'magnifyingglass', md: 'search' }} size={18} color={c.textMuted} />
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          placeholder="Przedmiot, imię, np. matura"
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.quickRow}>
        <QuickChip
          label={activeFilters ? `Filtry (${activeFilters})` : 'Filtry'}
          icon={{ ios: 'slider.horizontal.3', md: 'tune' }}
          selected={activeFilters > 0}
          onPress={() => setFiltersOpen(true)}
        />
        <QuickChip label={when || 'Kiedy?'} icon={{ ios: 'calendar', md: 'calendar_month' }} selected={!!day} onPress={() => setFiltersOpen(true)} />
        {Platform.OS !== 'web' && (
          <QuickChip
            label={locating ? 'Szukam…' : 'Najbliżej mnie'}
            icon={{ ios: 'location', md: 'near_me' }}
            selected={!!near}
            onPress={toggleNear}
            disabled={locating}
          />
        )}
        {MODES.map((m) => (
          <QuickChip key={m.value} label={m.label} icon={m.icon} selected={mode === m.value} onPress={() => setMode(mode === m.value ? '' : m.value)} />
        ))}
      </ScrollView>

      {error && <ErrorBox message={error} onRetry={reload} />}

      {browsing ? (
        data && (
          <>
            {mine.length > 0 && (
              <>
                <SectionHeader title="Twoje przedmioty" action="Zmień" onAction={() => router.push('/przedmioty')} />
                <CategoryList subjects={mine} onPick={pickSubject} />
              </>
            )}
            <SectionHeader title={mine.length ? 'Pozostałe przedmioty' : 'Najpopularniejsze przedmioty'} />
            <CategoryList subjects={others} onPick={pickSubject} />
            <Button variant="outline" title={`Wszyscy korepetytorzy (${data.total})`} onPress={() => setResults(true)} />
          </>
        )
      ) : (
        <>
          {data && (
            <UnderlineTabs
              items={[{ value: '', label: 'Wszystkie' }, ...subjects.map((s) => ({ value: s.slug, label: s.name }))]}
              value={subject}
              onChange={pickSubject}
            />
          )}
          {data && (
            <View style={styles.countRow}>
              <AppText variant="muted" style={{ flex: 1 }}>
                {data.total > 0 ? `${tutorsCount(data.total)}${when ? `, wolni: ${when}` : ''}${near ? ', od najbliższych' : ''}` : ' '}
              </AppText>
              <Pressable onPress={backToCategories} hitSlop={8} accessibilityRole="button">
                <Text style={{ color: c.accentInk, fontWeight: '600' }}>Wszystkie przedmioty</Text>
              </Pressable>
            </View>
          )}

          {data && data.total === 0 && (
            <View style={[styles.noResults, { backgroundColor: c.muted }]}>
              <AppText style={{ fontSize: 22, fontWeight: '700' }}>Brak wyników</AppText>
              <AppText variant="muted">{q ? `Nikogo dla „${q}”.` : 'Nikogo nie znaleźliśmy dla tych filtrów.'}</AppText>
              <AppText style={{ fontWeight: '600', marginTop: Spacing.sm }}>Co możesz zrobić:</AppText>
              <AppText variant="small">• Sprawdź pisownię albo wpisz samo słowo, np. „matma” zamiast całego zdania.</AppText>
              <AppText variant="small">• Wyłącz część filtrów albo wybierz inną formę lekcji.</AppText>
              <AppText variant="small">• Wybierz przedmiot z listy poniżej.</AppText>
              {(activeFilters > 0 || mode || near) && (
                <Button
                  size="sm"
                  variant="outline"
                  title="Wyczyść filtry"
                  onPress={() => {
                    clearFilters();
                    setMode('');
                    setNear(null);
                  }}
                />
              )}
            </View>
          )}
          {data && data.total === 0 && (
            <>
              <SectionHeader title="Przedmioty" />
              <CategoryList
                subjects={data.subjects}
                onPick={(slug) => {
                  setText('');
                  setQ('');
                  pickSubject(slug);
                }}
              />
            </>
          )}

          {shown.map((t) => (
            <TutorListCard key={t.slug} tutor={t} showHeart={payer} />
          ))}
          {data && shown.length < data.total && (
            <Button variant="outline" title={`Pokaż więcej (${data.total - shown.length})`} loading={loadingMore} onPress={loadMore} />
          )}
        </>
      )}

      <Modal visible={filtersOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setFiltersOpen(false)}>
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
          <View style={styles.sheetHeader}>
            <AppText variant="title" style={{ flex: 1, fontSize: 24 }}>
              Filtry
            </AppText>
            {activeFilters > 0 && <Button size="sm" variant="ghost" title="Wyczyść" onPress={clearFilters} />}
          </View>
          {data && (
            <ScrollView contentContainerStyle={styles.sheetBody}>
              <AppText variant="heading">Kiedy?</AppText>
              <AppText variant="muted">Pokażemy tylko korepetytorów z wolną lekcją w tym dniu (i godzinie).</AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.quickRow}>
                <Chip
                  label="Dowolny dzień"
                  selected={!day}
                  onPress={() => {
                    setDay('');
                    setHour(null);
                  }}
                />
                {NEXT_DAYS().map((d) => (
                  <Chip key={d} label={dayLabel(d)} selected={day === d} onPress={() => setDay(d)} />
                ))}
              </ScrollView>
              {day ? (
                <View style={styles.wrap}>
                  <Chip label="Dowolna godzina" selected={hour === null} onPress={() => setHour(null)} />
                  {HOURS.map((h) => (
                    <Chip key={h} label={`${h}:00`} selected={hour === h} onPress={() => setHour(h)} />
                  ))}
                </View>
              ) : null}

              <AppText variant="heading">Kolejność</AppText>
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
              <AppText variant="heading">Poziom</AppText>
              <View style={styles.wrap}>
                <Chip label="Każdy" selected={!level} onPress={() => setLevel('')} />
                {data.levels.map((l) => (
                  <Chip key={l.value} label={l.label} selected={level === l.value} onPress={() => setLevel(l.value)} />
                ))}
              </View>
              <AppText variant="heading">Miasto (lekcje na miejscu)</AppText>
              <View style={styles.wrap}>
                <Chip label="Każde" selected={!city} onPress={() => setCity('')} />
                {data.cities.map((ct) => (
                  <Chip key={ct.slug} label={ct.name} selected={city === ct.slug} onPress={() => setCity(ct.slug)} />
                ))}
              </View>
              <AppText variant="heading">Cena za 60 min do</AppText>
              <View style={styles.wrap}>
                {PRICES.map((p) => (
                  <Chip key={p} label={p ? `${p} zł` : 'Bez limitu'} selected={maxPrice === p} onPress={() => setMaxPrice(p)} />
                ))}
              </View>
              <AppText variant="heading">Inne</AppText>
              <View style={styles.wrap}>
                <Chip label="Tylko zweryfikowani" selected={verified} onPress={() => setVerified((v) => !v)} />
                <Chip label="Zniżka na pierwszą lekcję" selected={trial} onPress={() => setTrial((v) => !v)} />
              </View>
            </ScrollView>
          )}
          <View style={[styles.sheetFooter, { borderColor: c.border }]}>
            <Button
              variant="accent"
              title={data ? `Pokaż wyniki (${data.total})` : 'Pokaż wyniki'}
              onPress={() => {
                setResults(true);
                setFiltersOpen(false);
              }}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 48 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10 },
  bleed: { marginHorizontal: -Spacing.lg },
  quickRow: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 9 },
  quickText: { fontSize: 14, fontWeight: '600' },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  noResults: { borderRadius: Radius.xl, padding: Spacing.lg, gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  sheet: { flex: 1 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', padding: Spacing.lg, paddingBottom: Spacing.sm },
  sheetBody: { padding: Spacing.lg, gap: Spacing.md },
  sheetFooter: { borderTopWidth: StyleSheet.hairlineWidth, padding: Spacing.lg, paddingBottom: Spacing.xl * 1.5 },
});
