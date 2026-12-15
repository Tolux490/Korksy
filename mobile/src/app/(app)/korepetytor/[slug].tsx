import type { LessonMode, TutorDetail } from '@korki/api-types';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { InfoList, InfoRow } from '@/components/info-list';
import { HeartButton, reviewsCount, TrustRow } from '@/components/tutor-card';
import { AppText, Avatar, Button, ErrorBox, Loading, Screen, SectionHeader } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { monthYear, pln, ratingText, timeAgo } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { BRAND_NAME } from '@/lib/brand';

const MODE_LABEL: Record<LessonMode, string> = { online: 'Online', at_tutor: 'U korepetytora', at_student: 'U ucznia' };
/** Ile opinii widać od razu; resztę pokazuje "Pokaż wszystkie". */
const FIRST_REVIEWS = 3;

/** Profil korepetytora jak profil sprzedawcy w Fiverr: nagłówek z oceną, opis, informacje z ikonami, cennik, ocena i opinie. */
export default function TutorScreen() {
  const c = useColors();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useSession();
  const { data: t, error, reload } = useApi<TutorDetail>(`/api/v1/tutors/${slug}`);
  const [opening, setOpening] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const [allReviews, setAllReviews] = useState(false);
  const canBook = user?.role === 'parent' || user?.role === 'adult_student';

  if (error && !t) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!t) return <Loading />;

  async function write() {
    setOpening(true);
    try {
      const { conversationId } = await apiPost<{ conversationId: string }>('/api/v1/conversations', { tutorSlug: t!.slug });
      router.push({ pathname: '/rozmowa/[id]', params: { id: conversationId } });
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setOpening(false);
    }
  }

  const modes = [...new Set(t.offerings.flatMap((o) => o.modes))];
  const place = [t.city, t.district].filter(Boolean).join(', ');
  const info = [
    place && { icon: { ios: 'mappin.and.ellipse', md: 'location_on' }, label: 'Lokalizacja', value: place },
    modes.length > 0 && { icon: { ios: 'video', md: 'videocam' }, label: 'Forma lekcji', value: modes.map((m) => MODE_LABEL[m]).join(', ') },
    t.offerings.length > 0 && { icon: { ios: 'books.vertical', md: 'library_books' }, label: 'Przedmioty', value: t.offerings.map((o) => o.subject).join(', ') },
    t.verified && { icon: { ios: 'checkmark.seal', md: 'verified' }, label: 'Weryfikacja', value: `Tożsamość potwierdzona przez ${BRAND_NAME}` },
    t.education && { icon: { ios: 'graduationcap', md: 'school' }, label: 'Wykształcenie', value: t.education },
    t.experience && { icon: { ios: 'briefcase', md: 'work' }, label: 'Doświadczenie', value: t.experience },
    t.trialPricePct !== null && {
      icon: { ios: 'gift', md: 'redeem' },
      label: 'Pierwsza lekcja',
      value: t.trialPricePct === 0 ? 'Bezpłatna lekcja próbna' : `Lekcja próbna za ${t.trialPricePct}% ceny`,
    },
    { icon: { ios: 'arrow.uturn.backward.circle', md: 'event_busy' }, label: 'Odwołanie', value: `Bezpłatne do ${t.cancellationWindowH} h przed lekcją` },
    t.memberSince && { icon: { ios: 'calendar', md: 'calendar_month' }, label: `Na ${BRAND_NAME} od`, value: monthYear(t.memberSince) },
  ].filter((row) => !!row) as { icon: Parameters<typeof InfoRow>[0]['icon']; label: string; value: string }[];

  const distribution = t.ratingDistribution ?? [];
  const reviews = allReviews ? t.reviews : t.reviews.slice(0, FIRST_REVIEWS);

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerRight: canBook ? () => <HeartButton slug={t.slug} saved={t.saved} size={24} /> : undefined }} />

      <View style={styles.header}>
        <Avatar name={t.name} uri={t.photoUrl} size={76} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
              {t.name}
            </Text>
            {t.verified && <Icon name={{ ios: 'checkmark.seal.fill', md: 'verified' }} size={20} color={c.accent} />}
          </View>
          <TrustRow tutor={t} />
        </View>
      </View>

      {canBook && (
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            <Button variant="accent" title="Zarezerwuj lekcję" onPress={() => router.push({ pathname: '/rezerwuj/[slug]', params: { slug: t.slug } })} />
          </View>
          <Button variant="outline" title="Napisz" loading={opening} onPress={write} icon={<Icon name={{ ios: 'bubble.left', md: 'chat' }} size={16} color={c.text} />} />
        </View>
      )}

      {t.bio && (
        <View style={{ gap: Spacing.sm }}>
          <SectionHeader title="O mnie" />
          <AppText style={styles.bio} numberOfLines={bioOpen ? undefined : 4}>
            {t.bio}
          </AppText>
          {t.bio.length > 180 && (
            <Pressable onPress={() => setBioOpen((o) => !o)} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
              <Text style={{ color: c.text, fontWeight: '700', textDecorationLine: 'underline' }}>{bioOpen ? 'Mniej' : 'Więcej'}</Text>
            </Pressable>
          )}
        </View>
      )}

      <InfoList>
        {info.map((row, i) => (
          <InfoRow key={row.label} first={i === 0} icon={row.icon} label={row.label} value={row.value} numberOfLines={3} />
        ))}
      </InfoList>

      <SectionHeader title="Cennik" />
      <InfoList>
        {t.offerings.map((o, i) => (
          <View key={o.id} style={[styles.offer, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontWeight: '700', fontSize: 16 }}>{o.subject}</AppText>
              <AppText variant="muted">{o.modes.map((m) => MODE_LABEL[m]).join(', ')}</AppText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              {o.prices.map((p) => (
                <Text key={p.duration} style={{ color: c.textMuted, fontSize: 13 }}>
                  {p.duration} min <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{pln(p.price)}</Text>
                </Text>
              ))}
            </View>
          </View>
        ))}
      </InfoList>

      <View style={styles.ratingHead}>
        <Text style={[styles.sectionTitle, { color: c.text }]}>Ocena ogólna</Text>
        {t.rating && t.ratingCount > 0 ? (
          <View style={styles.bigRating}>
            <Icon name={{ ios: 'star.fill', md: 'star' }} size={20} color={c.star} />
            <Text style={[styles.sectionTitle, { color: c.text }]}>{ratingText(t.rating)}</Text>
          </View>
        ) : null}
      </View>
      {t.ratingCount > 0 ? (
        <View style={{ gap: 6 }}>
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = distribution[stars - 1] ?? 0;
            const share = t.ratingCount ? count / t.ratingCount : 0;
            return (
              <View key={stars} style={styles.barRow}>
                <Text style={[styles.barLabel, { color: c.text }]}>{stars}</Text>
                <Icon name={{ ios: 'star.fill', md: 'star' }} size={12} color={c.star} />
                <View style={[styles.bar, { backgroundColor: c.muted }]}>
                  <View style={[styles.barFill, { backgroundColor: c.star, width: `${Math.round(share * 100)}%` }]} />
                </View>
                <Text style={[styles.barCount, { color: c.textMuted }]}>{count}</Text>
              </View>
            );
          })}
        </View>
      ) : (
        <AppText variant="muted">
          Ten profil jest nowy na {BRAND_NAME} i nie ma jeszcze opinii. Opinię może wystawić tylko rodzic albo uczeń po odbytej lekcji.
        </AppText>
      )}

      {t.reviews.length > 0 && (
        <>
          <SectionHeader
            title={reviewsCount(t.ratingCount)}
            action={t.reviews.length > FIRST_REVIEWS ? (allReviews ? 'Pokaż mniej' : 'Pokaż wszystkie') : undefined}
            onAction={() => setAllReviews((a) => !a)}
          />
          {reviews.map((r, i) => (
            <View key={r.id ?? r.createdAt} style={[styles.review, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
              <View style={[styles.reviewIcon, { backgroundColor: c.accentSoft }]}>
                <Icon name={{ ios: 'person.fill', md: 'person' }} size={20} color={c.accentInk} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.reviewTop}>
                  <View style={{ flex: 1, gap: 1 }}>
                    <View style={styles.nameRow}>
                      <AppText style={{ fontWeight: '700' }}>Opinia po lekcji</AppText>
                      <Icon name={{ ios: 'checkmark.seal.fill', md: 'verified' }} size={14} color={c.accent} />
                    </View>
                    <AppText variant="muted">{timeAgo(r.createdAt)}</AppText>
                  </View>
                  <View style={styles.bigRating}>
                    <Icon name={{ ios: 'star.fill', md: 'star' }} size={14} color={c.star} />
                    <Text style={{ color: c.text, fontWeight: '700' }}>{ratingText(r.rating)}</Text>
                  </View>
                </View>
                {r.text ? <AppText>{r.text}</AppText> : <AppText variant="muted">Bez komentarza.</AppText>}
              </View>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: Spacing.lg, alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  bio: { fontSize: 16, lineHeight: 23 },
  offer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg },
  ratingHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm },
  sectionTitle: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3 },
  bigRating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  barLabel: { width: 10, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  bar: { flex: 1, height: 8, borderRadius: Radius.full, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: Radius.full },
  barCount: { width: 28, fontSize: 13, textAlign: 'right' },
  review: { flexDirection: 'row', gap: Spacing.md, paddingTop: Spacing.md },
  reviewIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  reviewTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
});
