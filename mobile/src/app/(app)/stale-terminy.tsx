import type { BookingResponse, StandingItem } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { DatePickerField, TimePickerField } from '@/components/picker-field';
import { nextDate, WEEKDAY_NAMES } from '@/components/standing-form';
import { AppText, Badge, Button, Card, Chip, ErrorBox, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { checkoutReturnUrl, payInApp } from '@/lib/checkout';
import { isoToLocal, parseDate, parseTime, plDate, pln, shortDateTime } from '@/lib/dates';

const SHORT = ['Pon', 'Wto', 'Śro', 'Czw', 'Pią', 'Sob', 'Nie'];
const MODE = { online: 'online', at_tutor: 'u korepetytora', at_student: 'u ucznia' } as const;

/** Stałe terminy: propozycje do potwierdzenia, najbliższe lekcje z płatnością, zmiana godziny, pominięcie tygodnia, koniec. */
export default function StandingScreen() {
  const { data, error, refreshing, reload } = useApi<{ standing: StandingItem[] }>('/api/v1/standing');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {data.standing.length === 0 && (
        <Card>
          <AppText variant="heading">Brak stałych terminów</AppText>
          <AppText variant="muted">
            Stały termin to ta sama godzina co tydzień, zarezerwowana dla ucznia. Korepetytor proponuje go w karcie ucznia, a rodzic potwierdza tutaj.
          </AppText>
        </Card>
      )}
      {data.standing.map((s) => (
        <StandingCard key={s.id} item={s} onChange={reload} />
      ))}
    </Screen>
  );
}

function StandingCard({ item: s, onChange }: { item: StandingItem; onChange: () => void }) {
  const c = useColors();
  const [autoCharge, setAutoCharge] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const title = `${WEEKDAY_NAMES[s.weekday - 1]} ${s.start}`;
  const other = s.role === 'tutor' ? s.studentName : s.tutorName;

  async function run(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    try {
      const message = await fn();
      if (message) Alert.alert('Gotowe', message);
      onChange();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const accept = () =>
    run('accept', async () => {
      const res = await apiPost<BookingResponse>(`/api/v1/standing/${s.id}/accept`, { autoCharge, appReturnUrl: checkoutReturnUrl() });
      if (!res.checkoutUrl) return 'Stały termin potwierdzony.';
      const outcome = await payInApp(res.checkoutUrl, res.bookingId);
      if (outcome.status === 'cancelled') return 'Płatność przerwana. Propozycja czeka, możesz potwierdzić później.';
      return outcome.status === 'confirmed' ? 'Stały termin potwierdzony, pierwsza lekcja opłacona.' : 'Płatność w toku. Potwierdzenie pojawi się za chwilę.';
    });

  const end = () =>
    Alert.alert(
      s.status === 'proposed' ? (s.role === 'tutor' ? 'Wycofać propozycję?' : 'Odrzucić propozycję?') : 'Zakończyć stały termin?',
      s.status === 'proposed' ? undefined : 'Nieopłacone lekcje znikną z kalendarza. Opłacone odbędą się normalnie.',
      [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: s.status === 'proposed' ? (s.role === 'tutor' ? 'Wycofaj' : 'Odrzuć') : 'Zakończ',
          style: 'destructive',
          onPress: () => run('end', async () => (await apiPost<{ message: string }>(`/api/v1/standing/${s.id}/end`)).message),
        },
      ],
    );

  const skip = (lessonId: string, when: string) =>
    Alert.alert('Pominąć ten tydzień?', when, [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Pomiń', onPress: () => run('skip', async () => (await apiPost<{ message: string }>(`/api/v1/standing/${s.id}/skip`, { lessonId })).message) },
    ]);

  return (
    <Card style={s.status === 'proposed' && s.role === 'payer' ? { borderColor: c.primary } : undefined}>
      <View style={styles.row}>
        <AppText variant="heading" style={{ flex: 1 }}>
          {title.charAt(0).toUpperCase() + title.slice(1)}
        </AppText>
        <Badge
          label={s.status === 'proposed' ? 'propozycja' : s.awaitingPayment ? 'czeka na płatność' : 'aktywny'}
          tone={s.status === 'proposed' || s.awaitingPayment ? 'secondary' : 'default'}
        />
      </View>
      <AppText variant="small">
        {s.subject} · {s.duration} min · {MODE[s.mode]} · {s.role === 'tutor' ? other : `z ${other}${s.studentName ? `, dla: ${s.studentName}` : ''}`}
      </AppText>
      {s.price != null && <AppText variant="muted">{pln(s.price)} za lekcję, płatne co tydzień</AppText>}
      {s.note && <AppText variant="muted">„{s.note}”</AppText>}

      {s.status === 'proposed' && s.role === 'payer' && (
        <>
          <AppText variant="label">Jak płacisz za kolejne lekcje?</AppText>
          <View style={styles.wrap}>
            <Chip label="Automatycznie z karty" selected={autoCharge} onPress={() => setAutoCharge(true)} />
            <Chip label="Sam, przed każdą lekcją" selected={!autoCharge} onPress={() => setAutoCharge(false)} />
          </View>
          <AppText variant="muted">
            {autoCharge
              ? 'Zapiszemy kartę przy pierwszej płatności i pobierzemy opłatę 72 h przed każdą lekcją. Dostaniesz potwierdzenie.'
              : 'Przypomnimy Ci przed każdą lekcją. Zapłać BLIK-iem, kartą albo przelewem najpóźniej 24 h przed, inaczej termin się zwolni.'}
          </AppText>
          <Button title="Potwierdź i zapłać za pierwszą lekcję" loading={busy === 'accept'} onPress={accept} />
          <Button variant="ghost" title="Odrzuć" onPress={end} />
        </>
      )}

      {s.status === 'proposed' && s.role === 'tutor' && (
        <>
          <AppText variant="muted">Czeka na potwierdzenie i pierwszą płatność rodzica.</AppText>
          <Button variant="ghost" title="Wycofaj propozycję" onPress={end} />
        </>
      )}

      {s.status === 'active' && (
        <>
          {s.autoCharge != null && (
            <AppText variant="muted">{s.autoCharge ? 'Płatność: automatycznie z karty 72 h przed.' : 'Płatność: rodzic płaci sam, do 24 h przed lekcją.'}</AppText>
          )}
          <View style={[styles.list, { borderColor: c.border }]}>
            {s.upcoming.length === 0 && <AppText variant="muted">Kolejne lekcje pojawią się wkrótce.</AppText>}
            {s.upcoming.map((l, i) => {
              const payBy = l.payBy ? isoToLocal(l.payBy) : null;
              return (
                <View key={l.lessonId} style={[styles.lesson, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
                  <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.lessonId } })}>
                    <AppText style={{ fontWeight: '600' }}>{shortDateTime(l.date, l.start)}</AppText>
                    <AppText variant="muted">{l.paid ? 'opłacona' : payBy ? `do opłacenia do ${shortDateTime(payBy.date, payBy.time)}` : l.statusLabel}</AppText>
                  </Pressable>
                  {!l.paid && s.role === 'payer' && (
                    <Button size="sm" title="Opłać" onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.lessonId } })} />
                  )}
                  {!l.paid && <Button size="sm" variant="ghost" title="Pomiń" onPress={() => skip(l.lessonId, shortDateTime(l.date, l.start))} />}
                </View>
              );
            })}
          </View>
        </>
      )}

      {editing ? (
        <EditForm item={s} onDone={() => { setEditing(false); onChange(); }} onCancel={() => setEditing(false)} />
      ) : (
        <View style={styles.wrap}>
          <Button size="sm" variant="outline" title="Zmień dzień lub godzinę" onPress={() => setEditing(true)} />
          {s.status === 'active' && <Button size="sm" variant="ghost" title="Zakończ" loading={busy === 'end'} onPress={end} />}
        </View>
      )}
    </Card>
  );
}

function EditForm({ item: s, onDone, onCancel }: { item: StandingItem; onDone: () => void; onCancel: () => void }) {
  const [weekday, setWeekday] = useState(s.weekday);
  const [start, setStart] = useState(s.start);
  const [from, setFrom] = useState(plDate(nextDate(s.weekday)));
  const [busy, setBusy] = useState(false);

  async function save() {
    const time = parseTime(start);
    const fromDate = parseDate(from);
    if (!time || !fromDate) return Alert.alert('Sprawdź pola', 'Podaj godzinę i datę, od kiedy obowiązuje zmiana.');
    setBusy(true);
    try {
      const res = await apiPut<{ message: string }>(`/api/v1/standing/${s.id}`, { weekday, start: time, from: fromDate });
      Alert.alert('Zmieniono', res.message);
      onDone();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: Spacing.sm }}>
      <AppText variant="label">Nowy dzień</AppText>
      <View style={styles.wrap}>
        {SHORT.map((name, i) => (
          <Chip key={name} label={name} selected={weekday === i + 1} onPress={() => setWeekday(i + 1)} />
        ))}
      </View>
      <View style={styles.pair}>
        <View style={{ flex: 1 }}>
          <TimePickerField label="Godzina" value={start} onChange={setStart} />
        </View>
        <View style={{ flex: 1 }}>
          <DatePickerField label="Od kiedy" value={from} onChange={setFrom} />
        </View>
      </View>
      <AppText variant="muted">Nieopłacone lekcje od tego dnia przeniesiemy. Opłacone zostają (możesz je przenieść osobno). Druga strona dostanie powiadomienie.</AppText>
      <Button title="Zapisz zmianę" loading={busy} onPress={save} />
      <Button variant="ghost" title="Anuluj" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, paddingHorizontal: Spacing.md },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm },
});
