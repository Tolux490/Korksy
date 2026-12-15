import type { SubjectItem, TutorCard } from '@korki/api-types';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText, Avatar, Pill } from '@/components/ui';
import { Radius, Spacing, useColors, useHue } from '@/constants/theme';
import { apiPut, errorMessage } from '@/lib/api';
import { isoToLocal, pln, ratingText, weekdayShort } from '@/lib/dates';
import { subjectLook } from '@/lib/subjects';
import { BRAND_NAME } from '@/lib/brand';

/** 1 opinia, 3 opinie, 12 opinii */
export function reviewsCount(n: number): string {
  if (n === 1) return '1 opinia';
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return `${n} ${few ? 'opinie' : 'opinii'}`;
}

const openProfile = (slug: string) => router.push({ pathname: '/korepetytor/[slug]', params: { slug } });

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

/** Imię z niebieskim znaczkiem weryfikacji (jak na profilach w Fiverr / Instagramie). */
function NameRow({ name, verified, size = 17 }: { name: string; verified: boolean; size?: number }) {
  const c = useColors();
  return (
    <View style={styles.nameRow}>
      <Text numberOfLines={1} style={[styles.name, { color: c.text, fontSize: size }]}>
        {name}
      </Text>
      {verified && <Icon name={{ ios: 'checkmark.seal.fill', md: 'verified' }} size={size - 1} color={c.accent} />}
    </View>
  );
}

/** Gwiazdka z oceną i liczbą opinii albo "Nowy na Korksy" (jeszcze bez opinii). */
export function TrustRow({ tutor: t, compact }: { tutor: Pick<TutorCard, 'rating' | 'ratingCount'>; compact?: boolean }) {
  const c = useColors();
  return (
    <View style={styles.trust}>
      {t.rating && t.ratingCount > 0 ? (
        <View style={styles.rating}>
          <Icon name={{ ios: 'star.fill', md: 'star' }} size={14} color={c.star} />
          <Text style={[styles.ratingValue, { color: c.text }]}>{ratingText(t.rating)}</Text>
          <Text style={[styles.ratingCount, { color: c.textMuted }]}>{compact ? `(${t.ratingCount})` : `(${reviewsCount(t.ratingCount)})`}</Text>
        </View>
      ) : (
        <Pill label={`Nowy na ${BRAND_NAME}`} tone="accent" />
      )}
    </View>
  );
}

const placeText = (t: TutorCard) => {
  const place = t.district ?? t.city;
  const online = t.modes.includes('online');
  if (place && online) return `${place} · także online`;
  return place ?? (online ? 'Online' : '');
};

/** Karta korepetytora w wyszukiwarce i na liście ulubionych. */
export function TutorListCard({ tutor: t, showHeart, onSavedChange }: { tutor: TutorCard; showHeart: boolean; onSavedChange?: (saved: boolean) => void }) {
  const c = useColors();
  const next = t.nextSlot ? isoToLocal(t.nextSlot) : null;
  const place = placeText(t);
  return (
    <Pressable
      onPress={() => openProfile(t.slug)}
      accessibilityLabel={`${t.name}, ${t.subjects.join(', ')}`}
      style={({ pressed }) => [styles.card, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={styles.row}>
        <Avatar name={t.name} uri={t.photoUrl} size={64} />
        <View style={{ flex: 1, gap: 4 }}>
          <NameRow name={t.name} verified={t.verified} />
          <AppText variant="muted" numberOfLines={1}>
            {t.subjects.join(', ')}
          </AppText>
          <TrustRow tutor={t} />
        </View>
        {showHeart && <HeartButton slug={t.slug} saved={t.saved} onChange={onSavedChange} />}
      </View>

      {(t.verified || next) && (
        <View style={styles.badges}>
          {t.verified && (
            <View style={[styles.slot, { backgroundColor: c.accentSoft }]}>
              <Icon name={{ ios: 'checkmark.seal.fill', md: 'verified' }} size={13} color={c.accentInk} />
              <Text style={[styles.slotText, { color: c.accentInk }]}>Zweryfikowany</Text>
            </View>
          )}
          {next && (
            <View style={[styles.slot, { backgroundColor: c.muted }]}>
              <Icon name={{ ios: 'clock', md: 'schedule' }} size={13} color={c.text} />
              <Text style={[styles.slotText, { color: c.text }]} numberOfLines={1}>
                Wolny: {weekdayShort(next.date)} {next.date.slice(8)}.{next.date.slice(5, 7)}, {next.time}
              </Text>
            </View>
          )}
        </View>
      )}

      <View style={[styles.footer, { borderColor: c.border }]}>
        <View style={styles.place}>
          {place ? (
            <>
              <Icon name={{ ios: 'mappin.and.ellipse', md: 'location_on' }} size={13} color={c.textMuted} />
              <AppText variant="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
                {place}
              </AppText>
            </>
          ) : null}
        </View>
        {t.priceFrom ? (
          <Text style={{ color: c.textMuted, fontSize: 13 }}>
            od <Text style={[styles.price, { color: c.text }]}>{pln(t.priceFrom)}</Text> / 60 min
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Pionowa karta do przewijanej w bok sekcji (jak "Recently viewed" w Fiverr): pasek w kolorze przedmiotu, zdjęcie, ocena, cena. */
export function TutorTile({ tutor: t, showHeart }: { tutor: TutorCard; showHeart: boolean }) {
  const c = useColors();
  const look = subjectLook(t.subjects[0] ?? '');
  const hue = useHue(look.hue);
  return (
    <Pressable
      onPress={() => openProfile(t.slug)}
      accessibilityLabel={`${t.name}, ${t.subjects.join(', ')}`}
      style={({ pressed }) => [styles.tile, { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.banner, { backgroundColor: hue.bg }]}>
        <View style={styles.bannerIcon}>
          <Icon name={look.icon} size={44} color={hue.fg} />
        </View>
        {showHeart && (
          <View style={[styles.bannerHeart, { backgroundColor: c.card }]}>
            <HeartButton slug={t.slug} saved={t.saved} size={18} />
          </View>
        )}
      </View>
      <View style={[styles.tileAvatar, { borderColor: c.card }]}>
        <Avatar name={t.name} uri={t.photoUrl} size={56} />
      </View>
      <View style={styles.tileBody}>
        <NameRow name={t.name} verified={t.verified} size={16} />
        <AppText variant="muted" numberOfLines={1}>
          {t.subjects.join(', ')}
        </AppText>
        <View style={styles.tileFooter}>
          <TrustRow tutor={t} compact />
          {t.priceFrom ? (
            <Text style={{ color: c.textMuted, fontSize: 12 }}>
              od <Text style={[styles.priceSm, { color: c.text }]}>{pln(t.priceFrom)}</Text>
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Kolorowy kafelek przedmiotu (jak "Popular services" w Fiverr). */
export function SubjectTile({ subject, onPress }: { subject: SubjectItem; onPress: () => void }) {
  const look = subjectLook(subject.slug);
  const hue = useHue(look.hue);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Szukaj: ${subject.name}`}
      style={({ pressed }) => [styles.subjectTile, { backgroundColor: hue.bg, opacity: pressed ? 0.85 : 1 }]}
    >
      <Icon name={look.icon} size={34} color={hue.fg} />
      <Text style={[styles.subjectName, { color: hue.fg }]} numberOfLines={2}>
        {subject.name}
      </Text>
    </Pressable>
  );
}

/** Lista przedmiotów z ikoną i opisem (jak "Categories" w Fiverr). */
export function CategoryList({ subjects, onPick }: { subjects: SubjectItem[]; onPick: (slug: string) => void }) {
  const c = useColors();
  return (
    <View style={[styles.categories, { borderColor: c.border, backgroundColor: c.card }]}>
      {subjects.map((s, i) => (
        <CategoryRow key={s.slug} subject={s} first={i === 0} onPress={() => onPick(s.slug)} />
      ))}
    </View>
  );
}

function CategoryRow({ subject, first, onPress }: { subject: SubjectItem; first: boolean; onPress: () => void }) {
  const c = useColors();
  const look = subjectLook(subject.slug);
  const hue = useHue(look.hue);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.category, pressed && { backgroundColor: c.muted }]}>
      <View style={[styles.categoryIcon, { backgroundColor: hue.bg }]}>
        <Icon name={look.icon} size={22} color={hue.fg} />
      </View>
      <View style={[styles.categoryBody, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontWeight: '600', fontSize: 16 }}>{subject.name}</AppText>
          <AppText variant="muted" numberOfLines={1}>
            {look.blurb}
          </AppText>
        </View>
        <Icon name={{ ios: 'chevron.right', md: 'chevron_right' }} size={14} color={c.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heart: { padding: 4, alignSelf: 'flex-start' },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.xl, padding: Spacing.lg, gap: Spacing.md },
  row: { flexDirection: 'row', gap: Spacing.md, alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { fontWeight: '700', flexShrink: 1 },
  trust: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingValue: { fontSize: 14, fontWeight: '700' },
  ratingCount: { fontSize: 13 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: Radius.full, paddingHorizontal: 9, paddingVertical: 5 },
  slotText: { fontSize: 12, fontWeight: '600' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.md },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  price: { fontSize: 17, fontWeight: '700' },
  priceSm: { fontSize: 14, fontWeight: '700' },
  tile: { width: 236, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.xl, overflow: 'hidden' },
  banner: { height: 84 },
  bannerIcon: { position: 'absolute', right: 14, bottom: 10, opacity: 0.9 },
  bannerHeart: { position: 'absolute', top: 10, right: 10, borderRadius: Radius.full, padding: 2 },
  tileAvatar: { marginTop: -30, marginLeft: Spacing.lg, borderWidth: 3, borderRadius: 34, alignSelf: 'flex-start' },
  tileBody: { padding: Spacing.lg, paddingTop: Spacing.sm, gap: 4 },
  tileFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm, marginTop: 6 },
  subjectTile: { width: 128, height: 140, borderRadius: Radius.xl, padding: 14, justifyContent: 'space-between' },
  subjectName: { fontSize: 16, fontWeight: '700' },
  categories: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.xl, overflow: 'hidden' },
  category: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingLeft: Spacing.lg },
  categoryIcon: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  categoryBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 14, paddingRight: Spacing.lg },
});
