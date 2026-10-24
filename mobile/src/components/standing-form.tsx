import type { LessonMode, TutorProfileData } from '@korki/api-types';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { DatePickerField, TimePickerField } from '@/components/picker-field';
import { AppText, Button, Card, Chip, Field } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { addDays, localToday, parseDate, parseTime, plDate, pln } from '@/lib/dates';

export const WEEKDAY_NAMES = ['poniedziałki', 'wtorki', 'środy', 'czwartki', 'piątki', 'soboty', 'niedziele'];
const SHORT = ['Pon', 'Wto', 'Śro', 'Czw', 'Pią', 'Sob', 'Nie'];
const MODE_LABEL: Record<LessonMode, string> = { online: 'Online', at_tutor: 'U mnie', at_student: 'U ucznia' };

const isoDow = (date: string) => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
/** Najbliższy dany dzień tygodnia od jutra. */
export const nextDate = (weekday: number) => {
  const tomorrow = addDays(localToday(), 1);
  return addDays(tomorrow, (weekday - isoDow(tomorrow) + 7) % 7);
};

/** Korepetytor proponuje uczniowi stały termin co tydzień; rodzic potwierdza i płaci w aplikacji albo na stronie. */
export function StandingForm({ studentId, studentName, onDone }: { studentId: string; studentName: string; onDone: () => void }) {
  const { data: profile } = useApi<TutorProfileData>('/api/v1/tutor/profile');
  const [offeringId, setOfferingId] = useState<string | null>(null);
  const [weekday, setWeekday] = useState(isoDow(addDays(localToday(), 1)));
  const [start, setStart] = useState('17:00');
  const [duration, setDuration] = useState<45 | 60 | 90>(60);
  const [mode, setMode] = useState<LessonMode | null>(null);
  const [address, setAddress] = useState('');
  const [first, setFirst] = useState(plDate(nextDate(weekday)));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (!profile) return null;
  const offering = profile.offerings.find((o) => o.id === offeringId) ?? profile.offerings[0];
  if (!offering) return <AppText variant="muted">Najpierw dodaj przedmiot z ceną w Przedmioty i ceny.</AppText>;
  const prices = { 45: offering.price45, 60: offering.price60, 90: offering.price90 } as const;
  const durations = ([45, 60, 90] as const).filter((d) => prices[d] != null);
  const dur = durations.includes(duration) ? duration : durations[0];
  const chosenMode = mode && offering.modes.includes(mode) ? mode : offering.modes[0];

  async function submit() {
    const firstDate = parseDate(first);
    const time = parseTime(start);
    if (!firstDate || !time) return Alert.alert('Sprawdź pola', 'Podaj datę pierwszej lekcji i godzinę.');
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>('/api/v1/standing', {
        studentId,
        offeringId: offering.id,
        weekday,
        start: time,
        duration: dur,
        mode: chosenMode,
        address: chosenMode === 'at_student' ? address.trim() : undefined,
        firstDate,
        note: note.trim() || undefined,
      });
      Alert.alert('Wysłano', res.message);
      onDone();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <AppText variant="heading">Ustal stały termin</AppText>
      <AppText variant="muted">
        {studentName} będzie miał(a) zarezerwowaną tę godzinę co tydzień. Rodzic potwierdza i płaci za każdą lekcję najpóźniej 24 h przed (albo
        automatycznie z karty). Prowizja jak zwykle.
      </AppText>
      {profile.offerings.length > 1 && (
        <View style={styles.wrap}>
          {profile.offerings.map((o) => (
            <Chip key={o.id} label={o.subject} selected={o.id === offering.id} onPress={() => setOfferingId(o.id)} />
          ))}
        </View>
      )}
      <AppText variant="label">Dzień tygodnia</AppText>
      <View style={styles.wrap}>
        {SHORT.map((name, i) => (
          <Chip
            key={name}
            label={name}
            selected={weekday === i + 1}
            onPress={() => {
              setWeekday(i + 1);
              setFirst(plDate(nextDate(i + 1)));
            }}
          />
        ))}
      </View>
      <View style={styles.pair}>
        <View style={{ flex: 1 }}>
          <TimePickerField label="Godzina" value={start} onChange={setStart} />
        </View>
        <View style={{ flex: 1 }}>
          <DatePickerField label="Pierwsza lekcja" value={first} onChange={setFirst} />
        </View>
      </View>
      <AppText variant="label">Długość</AppText>
      <View style={styles.wrap}>
        {durations.map((d) => (
          <Chip key={d} label={`${d} min · ${pln(prices[d]!)}`} selected={dur === d} onPress={() => setDuration(d)} />
        ))}
      </View>
      {offering.modes.length > 1 && (
        <>
          <AppText variant="label">Forma</AppText>
          <View style={styles.wrap}>
            {offering.modes.map((m) => (
              <Chip key={m} label={MODE_LABEL[m]} selected={chosenMode === m} onPress={() => setMode(m)} />
            ))}
          </View>
        </>
      )}
      {chosenMode === 'at_student' && <Field label="Adres ucznia" value={address} onChangeText={setAddress} />}
      <Field label="Wiadomość dla rodzica (opcjonalnie)" value={note} onChangeText={setNote} placeholder="np. jak ustaliliśmy, wtorki przed maturą" />
      <Button title={`Wyślij propozycję: ${WEEKDAY_NAMES[weekday - 1]} ${parseTime(start) ?? start}`} loading={busy} onPress={submit} />
      {isoDow(parseDate(first) ?? first) !== weekday && parseDate(first) && (
        <AppText variant="muted">Pierwsza lekcja będzie w najbliższy wybrany dzień tygodnia od tej daty.</AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
});
