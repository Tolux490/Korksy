import type { TutorDetail } from '@korki/api-types';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, StyleSheet, View } from 'react-native';

import { HeartButton } from '@/components/tutor-card';
import { AppText, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { pln } from '@/lib/dates';
import { useSession } from '@/lib/session';

const MODE_LABEL = { online: 'online', at_tutor: 'u korepetytora', at_student: 'u ucznia' } as const;

/** Profil korepetytora: opis, oferta z cenami, opinie; rezerwacja i wiadomość. */
export default function TutorScreen() {
  const c = useColors();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useSession();
  const { data: t, error, reload } = useApi<TutorDetail>(`/api/v1/tutors/${slug}`);
  const [opening, setOpening] = useState(false);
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

  return (
    <Screen>
      <Stack.Screen options={{ title: t.name, headerRight: canBook ? () => <HeartButton slug={t.slug} saved={t.saved} size={24} /> : undefined }} />
      <View style={styles.header}>
        {t.photoUrl ? (
          <Image source={{ uri: t.photoUrl }} style={styles.photo} />
        ) : (
          <View style={[styles.photo, styles.initial, { backgroundColor: c.muted }]}>
            <AppText variant="title">{t.name.charAt(0)}</AppText>
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="title">{t.name}</AppText>
          <AppText variant="small">
            {t.rating ? `★ ${t.rating.toFixed(1)} · ${t.ratingCount} opinii` : 'Nowy korepetytor'}
            {t.verified ? ' · zweryfikowany' : ''}
          </AppText>
          <AppText variant="muted">{[t.city, t.district].filter(Boolean).join(', ')}</AppText>
        </View>
      </View>

      {canBook && (
        <View style={{ gap: Spacing.sm }}>
          <Button title="Zarezerwuj lekcję" onPress={() => router.push({ pathname: '/rezerwuj/[slug]', params: { slug: t.slug } })} />
          <Button variant="outline" title="Napisz wiadomość" loading={opening} onPress={write} />
        </View>
      )}

      <Card>
        <AppText variant="heading">Cennik</AppText>
        {t.offerings.map((o) => (
          <View key={o.id} style={{ gap: 2 }}>
            <AppText style={{ fontWeight: '600' }}>{o.subject}</AppText>
            <AppText variant="small">{o.prices.map((p) => `${p.duration} min: ${pln(p.price)}`).join(' · ')}</AppText>
            <AppText variant="muted">{o.modes.map((m) => MODE_LABEL[m]).join(', ')}</AppText>
          </View>
        ))}
        {t.trialPricePct !== null && (
          <AppText variant="muted">
            Lekcja próbna: {t.trialPricePct === 0 ? 'bezpłatna' : `${t.trialPricePct}% ceny`}.
          </AppText>
        )}
        <AppText variant="muted">Bezpłatne odwołanie do {t.cancellationWindowH} h przed lekcją.</AppText>
      </Card>

      {t.bio && (
        <Card>
          <AppText variant="heading">O mnie</AppText>
          <AppText variant="small">{t.bio}</AppText>
          {t.education && <AppText variant="small">Wykształcenie: {t.education}</AppText>}
          {t.experience && <AppText variant="small">Doświadczenie: {t.experience}</AppText>}
        </Card>
      )}

      {t.reviews.length > 0 && (
        <Card>
          <AppText variant="heading">Opinie</AppText>
          {t.reviews.slice(0, 10).map((r) => (
            <View key={r.createdAt} style={{ gap: 2 }}>
              <AppText variant="small">{'★'.repeat(r.rating)}</AppText>
              {r.text && <AppText variant="small">{r.text}</AppText>}
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: Spacing.lg, alignItems: 'center' },
  photo: { width: 80, height: 80, borderRadius: 40 },
  initial: { alignItems: 'center', justifyContent: 'center' },
});
