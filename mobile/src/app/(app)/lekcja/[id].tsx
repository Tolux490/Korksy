import type { ActionResponse, BookingResponse, LessonDetail } from '@korki/api-types';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { DisputeCard, RescheduleCard, RescheduleDecision, ReviewCard } from '@/components/lesson-extras';
import { AppText, Badge, Button, Card, Chip, ErrorBox, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { checkoutReturnUrl, payInApp } from '@/lib/checkout';
import { longDate, pln, shortDateTime } from '@/lib/dates';
import { meetingLabel } from '@/lib/meeting';

/** Lekcja: gdzie, z kim, co przerobić, notatka i akcje zależne od roli (te same zasady co na stronie). */
export default function LessonScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: l, error, refreshing, reload } = useApi<LessonDetail>(`/api/v1/lessons/${id}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [refundTo, setRefundTo] = useState<'wallet' | 'card'>('wallet');

  async function act(key: string, run: () => Promise<string | null>) {
    setBusy(key);
    try {
      const message = await run();
      if (message) Alert.alert('Gotowe', message);
      await reload();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (error && !l) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!l) return <Loading />;

  const where =
    l.mode === 'online'
      ? `Online${l.joinOpensLater ? '. Link otworzy się 10 minut przed startem.' : ''}`
      : `${l.mode === 'at_tutor' ? (l.viewer === 'tutor' ? 'U Ciebie' : 'U korepetytora') : 'U ucznia'}${l.place ? `: ${l.place}` : ', adres pojawi się po opłaceniu'}`;

  const outcome = (value: 'attended' | 'student_no_show') =>
    act(value, async () => (await apiPost<ActionResponse>(`/api/v1/lessons/${l.id}/outcome`, { outcome: value })).message);

  const cancel = () =>
    Alert.alert('Odwołać lekcję?', l.actions.cancel?.message, [
      { text: 'Nie', style: 'cancel' },
      {
        text: 'Odwołaj',
        style: 'destructive',
        onPress: () => act('cancel', async () => (await apiPost<ActionResponse>(`/api/v1/lessons/${l.id}/cancel`, { refundTo })).message),
      },
    ]);

  const pay = () =>
    act('pay', async () => {
      const res = await apiPost<BookingResponse>(`/api/v1/lessons/${l.id}/pay`, { appReturnUrl: checkoutReturnUrl() });
      if (!res.checkoutUrl) return null;
      const outcome = await payInApp(res.checkoutUrl, null);
      return outcome.status === 'confirmed' ? 'Zapłacone. Lekcja jest potwierdzona.' : outcome.status === 'cancelled' ? null : 'Płatność w toku, za chwilę zobaczysz potwierdzenie.';
    });

  const payWallet = () => act('wallet', async () => (await apiPost<ActionResponse>(`/api/v1/lessons/${l.id}/pay-wallet`)).message);

  const message = () =>
    act('message', async () => {
      const { conversationId } = await apiPost<{ conversationId: string }>(`/api/v1/lessons/${l.id}/conversation`);
      router.push({ pathname: '/rozmowa/[id]', params: { id: conversationId } });
      return null;
    });

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Stack.Screen options={{ title: l.ref || 'Lekcja' }} />
      <View style={{ gap: 4 }}>
        <AppText variant="title">{longDate(l.date)}</AppText>
        <View style={styles.row}>
          <AppText variant="heading">
            {l.start}–{l.end}
          </AppText>
          <Badge label={l.statusLabel} tone={l.statusTone} />
        </View>
      </View>

      <Card>
        <AppText style={{ fontWeight: '600' }}>
          {l.subject} · {l.durationMin} min
        </AppText>
        <AppText variant="small">
          {l.viewer === 'tutor' ? `Uczeń: ${l.studentName}${l.studentLevel ? `, ${l.studentLevel}` : ''}` : `Korepetytor: ${l.tutorName} · Uczeń: ${l.studentName}`}
        </AppText>
        <AppText variant="small">{where}</AppText>
        {l.mapsUrl && <Button size="sm" variant="outline" title="Pokaż na mapie" onPress={() => Linking.openURL(l.mapsUrl!)} />}
        {l.meetingUrl && (
          <>
            <Button variant="accent" title={meetingLabel(l.meetingUrl)} onPress={() => Linking.openURL(l.meetingUrl!)} />
            <AppText variant="muted">Rozłączyło Cię? Stuknij jeszcze raz: link działa do 10 minut po końcu lekcji.</AppText>
          </>
        )}
        {l.viewer !== 'tutor' && l.price > 0 && <AppText variant="muted">Cena: {pln(l.price)}</AppText>}
        {l.payDirect && l.price > 0 && (
          <AppText variant="muted">
            {l.viewer === 'tutor'
              ? `Uczeń płaci Ci bezpośrednio (${pln(l.price)}), bez prowizji. Sposób płatności ustalcie na czacie.`
              : 'Płacisz bezpośrednio korepetytorowi (gotówka, BLIK albo przelew). Sposób ustalcie na czacie.'}
          </AppText>
        )}
      </Card>

      {l.prep.length > 0 && (
        <View style={[styles.box, { backgroundColor: c.muted }]}>
          <AppText style={{ fontWeight: '600' }}>Co przerobić</AppText>
          {l.prep.map((p) => (
            <AppText key={p.label} variant="small">
              <AppText variant="muted">{p.label}: </AppText>
              {p.text}
            </AppText>
          ))}
        </View>
      )}

      {(l.note || l.actions.editNote) && (
        <Card>
          <AppText variant="heading">Notatka z lekcji</AppText>
          {l.note ? (
            <>
              {l.note.topic && <NoteLine label="Temat" text={l.note.topic} />}
              {l.note.wentWell && <NoteLine label="Co poszło dobrze" text={l.note.wentWell} />}
              {l.note.toImprove && <NoteLine label="Do poprawy" text={l.note.toImprove} />}
              {l.note.homework && <NoteLine label="Praca domowa" text={l.note.homework} />}
              {l.note.progress && <NoteLine label="Postęp" text={`${l.note.progress}/5`} />}
            </>
          ) : (
            <AppText variant="muted">Po lekcji zapisz temat i pracę domową. Rodzic dostanie powiadomienie.</AppText>
          )}
          {l.privateNote && <NoteLine label="Twoja prywatna notatka" text={l.privateNote} />}
          {l.actions.editNote && (
            <Button size="sm" variant="outline" title={l.note ? 'Edytuj notatkę' : 'Dodaj notatkę'} onPress={() => router.push({ pathname: '/notatka/[id]', params: { id: l.id } })} />
          )}
        </Card>
      )}

      {l.actions.decideReschedule && <RescheduleDecision lesson={l} onDone={reload} />}
      {l.pendingReschedule && l.viewer === 'payer' && (
        <Card>
          <AppText variant="small">
            Czekasz na odpowiedź korepetytora w sprawie terminu: {shortDateTime(l.pendingReschedule.date, l.pendingReschedule.start)}.
          </AppText>
        </Card>
      )}

      {l.review && (
        <Card>
          <AppText variant="heading">Twoja opinia</AppText>
          <AppText>{'★'.repeat(l.review.rating)}</AppText>
          {l.review.text && <AppText variant="small">{l.review.text}</AppText>}
        </Card>
      )}
      {l.actions.review && <ReviewCard lessonId={l.id} onDone={reload} />}
      {l.dispute && (
        <Card>
          <AppText variant="small">{l.dispute.open ? 'Zgłoszony problem: sprawdzamy zgłoszenie.' : 'Zgłoszony problem: rozpatrzony, szczegóły wysłaliśmy e-mailem.'}</AppText>
        </Card>
      )}

      {l.actions.markOutcome && (
        <Card>
          <AppText variant="heading">Jak poszło?</AppText>
          <AppText variant="muted">Oznacz lekcję. Bez tego oznaczymy ją jako odbytą automatycznie po 24 godzinach.</AppText>
          <Button title="Lekcja się odbyła" loading={busy === 'attended'} onPress={() => outcome('attended')} />
          <Button
            variant="outline"
            title="Uczeń nie przyszedł"
            loading={busy === 'student_no_show'}
            onPress={() =>
              Alert.alert('Uczeń nie przyszedł?', 'Lekcja będzie płatna, a rodzic dostanie powiadomienie.', [
                { text: 'Anuluj', style: 'cancel' },
                { text: 'Tak, oznacz', onPress: () => outcome('student_no_show') },
              ])
            }
          />
        </Card>
      )}

      <View style={{ gap: Spacing.sm }}>
        {l.actions.payWithWallet && <Button title={`Zapłać z salda ${pln(l.price)}`} loading={busy === 'wallet'} onPress={payWallet} />}
        {l.actions.pay && (
          <Button variant={l.actions.payWithWallet ? 'outline' : 'primary'} title={`Zapłać ${pln(l.price)}`} loading={busy === 'pay'} onPress={pay} />
        )}
        {l.actions.message && (
          <Button
            variant="outline"
            title={l.viewer === 'tutor' ? 'Napisz do rodzica' : 'Napisz do korepetytora'}
            loading={busy === 'message'}
            onPress={message}
          />
        )}
      </View>

      {l.actions.reschedule && <RescheduleCard lesson={l} onDone={reload} />}

      {l.actions.cancel && (
        <Card>
          <AppText variant="heading">Odwołanie</AppText>
          <AppText variant="small" style={l.actions.cancel.severe ? { color: c.destructive } : undefined}>
            {l.actions.cancel.message}
          </AppText>
          {l.actions.cancel.refundChoice && (
            <View style={{ gap: 6 }}>
              <AppText variant="label">Dokąd oddać pieniądze?</AppText>
              <View style={styles.row}>
                <Chip label="Na saldo (od razu)" selected={refundTo === 'wallet'} onPress={() => setRefundTo('wallet')} />
                <Chip label="Na kartę (kilka dni)" selected={refundTo === 'card'} onPress={() => setRefundTo('card')} />
              </View>
            </View>
          )}
          <Button variant="outline" title="Odwołaj lekcję" loading={busy === 'cancel'} onPress={cancel} />
        </Card>
      )}

      {l.actions.disputeUntil && <DisputeCard lessonId={l.id} until={l.actions.disputeUntil} onDone={reload} />}
    </Screen>
  );
}

function NoteLine({ label, text }: { label: string; text: string }) {
  return (
    <AppText variant="small">
      <AppText variant="muted">{label}: </AppText>
      {text}
    </AppText>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.sm },
  box: { borderRadius: Radius.md, padding: Spacing.md, gap: 6 },
});
