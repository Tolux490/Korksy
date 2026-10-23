import type { BookingResponse, LessonMode, SlotDay, StudentItem, TutorDetail } from '@korki/api-types';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { dayOfMonth, pln, shortDateTime, weekdayShort } from '@/lib/dates';

const MODE_LABEL: Record<LessonMode, string> = { online: 'Online', at_tutor: 'U korepetytora', at_student: 'U ucznia' };

/**
 * Rezerwacja pojedynczej lub próbnej lekcji: przedmiot, długość, forma, dla kogo, termin.
 * Cenę i dostępność terminu i tak sprawdza serwer; płatność w przeglądarce (Stripe: BLIK, karta, Apple Pay).
 */
export default function BookScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data: tutor, error } = useApi<TutorDetail>(`/api/v1/tutors/${slug}`);
  const { data: students } = useApi<StudentItem[]>('/api/v1/students');
  if (error && !tutor) return <Screen><ErrorBox message={error} /></Screen>;
  if (!tutor || !students) return <Loading />;
  return <BookingForm tutor={tutor} students={students} />;
}

function BookingForm({ tutor, students }: { tutor: TutorDetail; students: StudentItem[] }) {
  const [offeringId, setOfferingId] = useState(tutor.offerings[0]?.id ?? '');
  const offering = tutor.offerings.find((o) => o.id === offeringId) ?? tutor.offerings[0];
  const [duration, setDuration] = useState<45 | 60 | 90>(offering?.prices.find((p) => p.duration === 60)?.duration ?? offering?.prices[0]?.duration ?? 60);
  const [mode, setMode] = useState<LessonMode>(offering?.modes[0] ?? 'online');
  const [studentId, setStudentId] = useState(students[0]?.id ?? '');
  const [trial, setTrial] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { data: slots } = useApi<SlotDay[]>(`/api/v1/tutors/${tutor.slug}/slots?duration=${duration}`);

  if (!offering) return <Screen><ErrorBox message="Ten korepetytor nie ma jeszcze oferty." /></Screen>;
  if (students.length === 0) {
    return (
      <Screen>
        <ErrorBox message="Najpierw dodaj profil dziecka na stronie (Panel → Dzieci), żeby zarezerwować dla niego lekcję." />
      </Screen>
    );
  }

  const base = offering.prices.find((p) => p.duration === duration)?.price ?? null;
  const price = base === null ? null : trial && tutor.trialPricePct !== null ? Math.round((base * tutor.trialPricePct) / 100) : base;
  const selectedDay = slots?.find((d) => d.date === day) ?? null;
  const chosen = selectedDay?.slots.find((s) => s.start === start) ?? null;

  function pickOffering(id: string) {
    const next = tutor.offerings.find((o) => o.id === id)!;
    setOfferingId(id);
    if (!next.prices.some((p) => p.duration === duration)) setDuration(next.prices[0].duration);
    if (!next.modes.includes(mode)) setMode(next.modes[0]);
  }

  async function book() {
    if (!start) return Alert.alert('Wybierz termin', 'Wybierz dzień i godzinę lekcji.');
    if (mode === 'at_student' && !address.trim()) return Alert.alert('Podaj adres', 'Napisz, gdzie ma się odbyć lekcja.');
    setSubmitting(true);
    try {
      const res = await apiPost<BookingResponse>('/api/v1/bookings', {
        tutorSlug: tutor.slug,
        offeringId: offering.id,
        studentId,
        start,
        duration,
        mode,
        kind: trial ? 'trial' : 'single',
        address: mode === 'at_student' ? address.trim() : undefined,
        notes: notes.trim() || undefined,
      });
      if (res.checkoutUrl) {
        // płatność w przeglądarce; po powrocie lekcja jest w zakładce Lekcje (potwierdzenie przychodzi z webhooka Stripe)
        await WebBrowser.openBrowserAsync(res.checkoutUrl);
        Alert.alert('Sprawdź lekcję', 'Jeśli płatność się udała, lekcja jest już w zakładce Lekcje. Termin trzymamy przez 30 minut.');
      } else {
        Alert.alert('Zarezerwowano', 'Lekcja jest w zakładce Lekcje.');
      }
      router.replace('/');
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <AppText variant="title">{tutor.name}</AppText>

        <Section title="Przedmiot">
          {tutor.offerings.map((o) => (
            <Chip key={o.id} label={o.subject} selected={o.id === offering.id} onPress={() => pickOffering(o.id)} />
          ))}
        </Section>

        <Section title="Długość">
          {offering.prices.map((p) => (
            <Chip key={p.duration} label={`${p.duration} min · ${pln(p.price)}`} selected={duration === p.duration} onPress={() => { setDuration(p.duration); setStart(null); }} />
          ))}
        </Section>

        <Section title="Forma">
          {offering.modes.map((m) => (
            <Chip key={m} label={MODE_LABEL[m]} selected={mode === m} onPress={() => setMode(m)} />
          ))}
        </Section>

        {students.length > 1 && (
          <Section title="Dla kogo">
            {students.map((s) => (
              <Chip key={s.id} label={s.firstName} selected={studentId === s.id} onPress={() => setStudentId(s.id)} />
            ))}
          </Section>
        )}

        {tutor.trialPricePct !== null && (
          <Section title="Rodzaj">
            <Chip label="Zwykła lekcja" selected={!trial} onPress={() => setTrial(false)} />
            <Chip label={tutor.trialPricePct === 0 ? 'Próbna (bezpłatna)' : `Próbna (${tutor.trialPricePct}% ceny)`} selected={trial} onPress={() => setTrial(true)} />
          </Section>
        )}

        <View style={{ gap: 6 }}>
          <AppText variant="label">Dzień</AppText>
          {!slots ? (
            <AppText variant="muted">Sprawdzamy wolne terminy…</AppText>
          ) : slots.length === 0 ? (
            <AppText variant="muted">Brak wolnych terminów w najbliższych dwóch tygodniach. Napisz do korepetytora.</AppText>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hrow}>
              {slots.map((d) => (
                <Chip key={d.date} label={`${weekdayShort(d.date)} ${dayOfMonth(d.date)}`} selected={day === d.date} onPress={() => { setDay(d.date); setStart(null); }} />
              ))}
            </ScrollView>
          )}
        </View>

        {selectedDay && (
          <Section title="Godzina">
            {selectedDay.slots.map((s) => (
              <Chip key={s.start} label={s.time} selected={start === s.start} onPress={() => setStart(s.start)} />
            ))}
          </Section>
        )}

        {mode === 'at_student' && <Field label="Adres lekcji" value={address} onChangeText={setAddress} placeholder="Ulica, numer, miasto" />}
        <Field label="Wiadomość dla korepetytora (opcjonalnie)" value={notes} onChangeText={setNotes} multiline placeholder="np. Sprawdzian z ułamków w piątek" />

        <Card>
          <AppText variant="heading">{chosen && selectedDay ? shortDateTime(selectedDay.date, chosen.time) : 'Wybierz termin'}</AppText>
          <AppText variant="small">
            {offering.subject} · {duration} min · {MODE_LABEL[mode]}
          </AppText>
          {price !== null && <AppText variant="heading">{price === 0 ? 'Bezpłatnie' : pln(price)}</AppText>}
          <AppText variant="muted">
            Płacisz BLIK-iem, kartą albo Apple Pay. Bezpłatne odwołanie do {tutor.cancellationWindowH} h przed lekcją.
          </AppText>
          <Button title={price === 0 ? 'Zarezerwuj' : 'Zarezerwuj i zapłać'} loading={submitting} disabled={!start} onPress={book} />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{title}</AppText>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  hrow: { gap: Spacing.sm, paddingRight: Spacing.lg },
});
