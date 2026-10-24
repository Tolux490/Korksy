import type { LessonMode, SlotDay, TutorProfileData } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, Field, Loading } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { addDays, dayOfMonth, localToday, longDate, pln } from '@/lib/dates';

export const WEEKDAY_NAMES = ['poniedziałki', 'wtorki', 'środy', 'czwartki', 'piątki', 'soboty', 'niedziele'];
const SHORT = ['Pon', 'Wto', 'Śro', 'Czw', 'Pią', 'Sob', 'Nie'];
const MODE_LABEL: Record<LessonMode, string> = { online: 'Online', at_tutor: 'U mnie', at_student: 'U ucznia' };

const isoDow = (date: string) => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
/** Najbliższy dany dzień tygodnia od jutra. */
export const nextDate = (weekday: number) => {
  const tomorrow = addDays(localToday(), 1);
  return addDays(tomorrow, (weekday - isoDow(tomorrow) + 7) % 7);
};
const monthOf = (date: string) => longDate(date).split(' ').slice(2).join(' ');

/**
 * Korepetytor proponuje uczniowi stały termin co tydzień. Dzień, data pierwszej lekcji i godzina są wybierane
 * z wolnych terminów (godziny pracy minus zajęte), więc propozycja zawsze przejdzie; rodzic potwierdza i płaci.
 */
export function StandingForm({ studentId, studentName, onDone }: { studentId: string; studentName: string; onDone: () => void }) {
  const { data: profile } = useApi<TutorProfileData>('/api/v1/tutor/profile');
  const [offeringId, setOfferingId] = useState<string | null>(null);
  const [duration, setDuration] = useState<45 | 60 | 90>(60);
  const [weekday, setWeekday] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [mode, setMode] = useState<LessonMode | null>(null);
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const offering = profile ? (profile.offerings.find((o) => o.id === offeringId) ?? profile.offerings[0]) : null;
  const prices = offering ? ({ 45: offering.price45, 60: offering.price60, 90: offering.price90 } as const) : null;
  const durations = prices ? ([45, 60, 90] as const).filter((d) => prices[d] != null) : [];
  const dur = durations.includes(duration) ? duration : (durations[0] ?? 60);
  const { data: free, error: slotsError } = useApi<SlotDay[]>(profile?.slug && offering ? `/api/v1/tutors/${profile.slug}/slots?duration=${dur}` : null);

  if (!profile) return <Loading rows={1} />;
  if (!offering || !prices) return <AppText variant="muted">Najpierw dodaj przedmiot z ceną w Przedmioty i ceny.</AppText>;
  const chosenMode = mode && offering.modes.includes(mode) ? mode : offering.modes[0];

  // wolne dni (najbliższe 2 tygodnie) pogrupowane wg dnia tygodnia; od jutra
  const tomorrow = addDays(localToday(), 1);
  const days = (free ?? []).filter((d) => d.date >= tomorrow && d.slots.length > 0);
  const freeWeekdays = new Set(days.map((d) => isoDow(d.date)));
  const wd = weekday && freeWeekdays.has(weekday) ? weekday : null;
  const dates = wd ? days.filter((d) => isoDow(d.date) === wd) : [];
  const day = dates.find((d) => d.date === date) ?? dates[0];
  const times = day?.slots ?? [];
  const chosenTime = times.some((s) => s.time === time) ? time : null;

  async function submit() {
    if (!wd || !day || !chosenTime) return Alert.alert('Wybierz termin', 'Wybierz dzień tygodnia, datę pierwszej lekcji i godzinę.');
    setBusy(true);
    try {
      const res = await apiPost<{ message: string }>('/api/v1/standing', {
        studentId,
        offeringId: offering!.id,
        weekday: wd,
        start: chosenTime,
        duration: dur,
        mode: chosenMode,
        address: chosenMode === 'at_student' ? address.trim() : undefined,
        firstDate: day.date,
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
      <AppText variant="label">Długość</AppText>
      <View style={styles.wrap}>
        {durations.map((d) => (
          <Chip key={d} label={`${d} min · ${pln(prices[d]!)}`} selected={dur === d} onPress={() => setDuration(d)} />
        ))}
      </View>

      <AppText variant="label">Dzień tygodnia</AppText>
      {slotsError ? (
        <AppText variant="muted">Nie udało się pobrać wolnych terminów. Profil musi być widoczny, żeby proponować stały termin.</AppText>
      ) : !free ? (
        <AppText variant="muted">Sprawdzam wolne terminy…</AppText>
      ) : freeWeekdays.size === 0 ? (
        <>
          <AppText variant="muted">W najbliższych 2 tygodniach nie masz wolnych godzin. Dodaj godziny pracy w Grafiku.</AppText>
          <Button size="sm" variant="outline" title="Otwórz Grafik" onPress={() => router.push('/grafik')} />
        </>
      ) : (
        <View style={styles.wrap}>
          {SHORT.map((name, i) => (
            <Chip
              key={name}
              label={name}
              selected={wd === i + 1}
              disabled={!freeWeekdays.has(i + 1)}
              onPress={() => {
                setWeekday(i + 1);
                setDate(null);
                setTime(null);
              }}
            />
          ))}
        </View>
      )}

      {wd && (
        <>
          <AppText variant="label">Pierwsza lekcja</AppText>
          <View style={styles.wrap}>
            {dates.map((d) => (
              <Chip
                key={d.date}
                label={`${SHORT[isoDow(d.date) - 1]} ${dayOfMonth(d.date)} ${monthOf(d.date)}`}
                selected={day?.date === d.date}
                onPress={() => {
                  setDate(d.date);
                  setTime(null);
                }}
              />
            ))}
          </View>
          <AppText variant="label">Godzina (wolne)</AppText>
          <View style={styles.wrap}>
            {times.map((s) => (
              <Chip key={s.start} label={s.time} selected={chosenTime === s.time} onPress={() => setTime(s.time)} />
            ))}
          </View>
        </>
      )}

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
      <Button
        title={wd && chosenTime ? `Wyślij propozycję: ${WEEKDAY_NAMES[wd - 1]} ${chosenTime}` : 'Wybierz dzień i godzinę'}
        disabled={!wd || !chosenTime}
        loading={busy}
        onPress={submit}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
