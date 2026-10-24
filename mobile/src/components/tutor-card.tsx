import type { TutorCard } from '@korki/api-types';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiPut, errorMessage } from '@/lib/api';
import { isoToLocal, pln, shortDateTime } from '@/lib/dates';

/** Serduszko: dodaje / usuwa korepetytora z ulubionych (od razu na ekranie, w tle zapis). */
export function HeartButton({ slug, saved, onChange, size = 22 }: { slug: string; saved: boolean; onChange?: (saved: boolean) => void; size?: number }) {
  const c = useColors();
  const [on, setOn] = useState(saved);
  const [prev, setPrev] = useState(saved);
  // nowe dane z serwera (np. po odświeżeniu listy) nadpisują stan serduszka
  if (saved !== prev) {
    setPrev(saved);
    setOn(saved);
  }

  async function toggle() {
    const next = !on;
    setOn(next);
    Haptics.selectionAsync().catch(() => {});
    try {
      await apiPut(`/api/v1/favorites/${slug}`, { saved: next });
      onChange?.(next);
    } catch (e) {
      setOn(!next);
      Alert.alert('Nie udało się', errorMessage(e));
    }
  }

  return (
    <Pressable
      onPress={toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}
      style={({ pressed }) => [styles.heart, pressed && { opacity: 0.6 }]}
    >
      <Icon name={on ? { ios: 'heart.fill', md: 'favorite' } : { ios: 'heart', md: 'favorite_border' }} size={size} color={on ? c.destructive : c.textMuted} />
    </Pressable>
  );
}

/** Karta korepetytora jak w wyszukiwarce (także na liście ulubionych). */
export function TutorListCard({ tutor: t, showHeart, onSavedChange }: { tutor: TutorCard; showHeart: boolean; onSavedChange?: (saved: boolean) => void }) {
  const c = useColors();
  const next = t.nextSlot ? isoToLocal(t.nextSlot) : null;
  return (
    <Pressable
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
        {showHeart && <HeartButton slug={t.slug} saved={t.saved} onChange={onSavedChange} />}
      </View>
      <AppText variant="muted">
        {[t.city, t.district].filter(Boolean).join(', ')}
        {next ? ` · najbliższy termin: ${shortDateTime(next.date, next.time)}` : ''}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heart: { padding: 4, alignSelf: 'flex-start' },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.md, alignItems: 'center' },
  photo: { width: 56, height: 56, borderRadius: 28 },
  initial: { alignItems: 'center', justifyContent: 'center' },
});
