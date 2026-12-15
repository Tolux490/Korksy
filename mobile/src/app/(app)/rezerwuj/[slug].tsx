import type { BookingResponse, LessonMode, SlotDay, StudentItem, TutorDetail } from '@korki/api-types';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { checkoutReturnUrl, payInApp } from '@/lib/checkout';
import { dayOfMonth, lessonsCount, pln, shortDateTime, weekdayShort } from '@/lib/dates';

type Kind = 'lesson' | 'series' | 'package4' | 'package8' | 'from_package';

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
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [kind, setKind] = useState<Kind>('lesson');
  const [weeks, setWeeks] = useState(tutor.seriesWeeks[0] ?? 4);
  const [seriesPayment, setSeriesPayment] = useState<'upfront' | 'weekly'>('upfront');
  const [useWallet, setUseWallet] = useState(true);
  const { data: slots } = useApi<SlotDay[]>(`/api/v1/tutors/${tutor.slug}/slots?duration=${duration}`);

  if (!offering) return <Screen><ErrorBox message="Ten korepetytor nie ma jeszcze oferty." /></Screen>;
  if (students.length === 0) {
    return (
      <Screen>
        <ErrorBox message="Najpierw dodaj profil dziecka (Konto → Dzieci), żeby zarezerwować dla niego lekcję." />
      </Screen>
    );
  }

  // pierwsza lekcja u tego korepetytora ze zniżką próbną naliczana sama, bez wyboru (raz na dziecko)
  const trial = tutor.trialPricePct !== null && !tutor.trialUsedBy.includes(studentId);
  const priceRow = offering.prices.find((p) => p.duration === duration);
  const base = priceRow?.price ?? null;
  const lessonPrice = base === null ? null : trial ? Math.round((base * tutor.trialPricePct!) / 100) : base;
  // aktywny pakiet tego dziecka na ten przedmiot i długość: rezerwacja bez płacenia
  const pkg = tutor.packages.find((p) => p.studentId === studentId && p.offeringId === offering.id && p.duration === duration);
  // tryb bez płatności w aplikacji: tylko pojedyncza lekcja (albo z już opłaconego pakietu), płatność u korepetytora
  const direct = tutor.directPayment === true;
  const kinds: { value: Kind; label: string }[] = [
    ...(pkg ? [{ value: 'from_package' as const, label: `Z pakietu (zostało ${pkg.left})` }] : []),
    { value: 'lesson', label: trial ? 'Pierwsza lekcja' : 'Jedna lekcja' },
    ...(direct
      ? []
      : [
          { value: 'series' as const, label: 'Co tydzień' },
          ...(priceRow?.package4 ? [{ value: 'package4' as const, label: `Pakiet 4 lekcji · ${pln(priceRow.package4)}` }] : []),
          ...(priceRow?.package8 ? [{ value: 'package8' as const, label: `Pakiet 8 lekcji · ${pln(priceRow.package8)}` }] : []),
        ]),
  ];
  const effectiveKind: Kind = kinds.some((k) => k.value === kind) ? kind : 'lesson';
  const price =
    effectiveKind === 'from_package'
      ? 0
      : effectiveKind === 'package4'
        ? (priceRow?.package4 ?? null)
        : effectiveKind === 'package8'
          ? (priceRow?.package8 ?? null)
          : effectiveKind === 'series'
            ? base
            : lessonPrice;
  // saldo pokrywa pojedynczą (albo pierwszą) lekcję w całości
  const walletCovers = !direct && effectiveKind === 'lesson' && price !== null && price > 0 && tutor.walletBalance >= price;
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
        kind: effectiveKind === 'lesson' ? (trial ? 'trial' : 'single') : effectiveKind,
        weeks: effectiveKind === 'series' ? weeks : undefined,
        seriesPayment: effectiveKind === 'series' ? seriesPayment : undefined,
        packageId: effectiveKind === 'from_package' ? pkg?.id : undefined,
        useWallet: walletCovers && useWallet ? true : undefined,
        address: mode === 'at_student' ? address.trim() : undefined,
        notes: notes.trim() || undefined,
        appReturnUrl: checkoutReturnUrl(),
      });
      if (res.checkoutUrl) {
        const outcome = await payInApp(res.checkoutUrl, res.bookingId);
        if (outcome.status === 'cancelled') {
          // nic nie pobrane, termin wolny: zostajemy w formularzu, można spróbować jeszcze raz
          Alert.alert('Płatność przerwana', 'Nie pobraliśmy pieniędzy, termin jest znowu wolny.');
          return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert(
          outcome.status === 'confirmed' ? 'Lekcja zarezerwowana' : outcome.status === 'conflict' ? 'Termin zajęty' : 'Płatność w toku',
          outcome.status === 'confirmed'
            ? 'Zapłacone. Przypomnimy Ci o lekcji dzień wcześniej.'
            : outcome.status === 'conflict'
              ? 'Ktoś zajął ten termin w trakcie płatności. Pieniądze wracają w całości.'
              : 'Bank jeszcze potwierdza płatność. Lekcja pojawi się w zakładce Lekcje za chwilę.',
        );
        if (outcome.lessonId && outcome.status === 'confirmed') {
          router.replace({ pathname: '/lekcja/[id]', params: { id: outcome.lessonId } });
          return;
        }
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert(
          'Zarezerwowano',
          effectiveKind === 'series'
            ? 'Lekcje są w zakładce Lekcje.'
            : direct && price
              ? 'Lekcja jest w zakładce Lekcje. Płatność ustalcie z korepetytorem na czacie.'
              : 'Lekcja jest w zakładce Lekcje.',
        );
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


        <Section title="Rodzaj">
          {kinds.map((k) => (
            <Chip key={k.value} label={k.label} selected={effectiveKind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </Section>
        {effectiveKind === 'series' && (
          <>
            <Section title="Ile tygodni">
              {tutor.seriesWeeks.map((w) => (
                <Chip key={w} label={`${w} tygodni`} selected={weeks === w} onPress={() => setWeeks(w)} />
              ))}
            </Section>
            <Section title="Płatność">
              <Chip label="Z góry za wszystkie" selected={seriesPayment === 'upfront'} onPress={() => setSeriesPayment('upfront')} />
              <Chip label="Co tydzień z karty" selected={seriesPayment === 'weekly'} onPress={() => setSeriesPayment('weekly')} />
            </Section>
          </>
        )}

        <View style={{ gap: 6 }}>
          <AppText variant="label">{effectiveKind === 'series' ? 'Pierwsza lekcja' : 'Dzień'}</AppText>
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
          {price !== null && (
            <AppText variant="heading">
              {effectiveKind === 'from_package' ? 'W ramach pakietu' : price === 0 ? 'Bezpłatnie' : effectiveKind === 'series' ? `${pln(price)} za lekcję` : pln(price)}
            </AppText>
          )}
          {effectiveKind === 'series' && (
            <AppText variant="small">
              {lessonsCount(weeks)} o tej samej porze co tydzień.{' '}
              {seriesPayment === 'upfront' ? 'Płacisz z góry za wolne terminy.' : 'Karta zostanie obciążona przed każdą lekcją.'}
            </AppText>
          )}
          {(effectiveKind === 'package4' || effectiveKind === 'package8') && (
            <AppText variant="small">Pierwszą lekcję rezerwujesz teraz, kolejne z pakietu, gdy będzie Ci pasować (ważny 60 dni).</AppText>
          )}
          {walletCovers && (
            <View style={styles.wrap}>
              <Chip label={`Zapłać z salda (${pln(tutor.walletBalance)})`} selected={useWallet} onPress={() => setUseWallet((v) => !v)} />
            </View>
          )}
          {effectiveKind === 'lesson' && trial && base !== null && (
            <AppText variant="small">
              Pierwsza lekcja z tym korepetytorem {price === 0 ? 'jest bezpłatna' : `ze zniżką (zamiast ${pln(base)})`}. Kolejne po zwykłej cenie.
            </AppText>
          )}
          <AppText variant="muted">
            {direct
              ? `${price ? 'Nic nie płacisz w aplikacji. Za lekcję płacisz bezpośrednio korepetytorowi (gotówka, BLIK albo przelew), sposób ustalicie na czacie. ' : ''}Bezpłatne odwołanie do ${tutor.cancellationWindowH} h przed lekcją.`
              : `Płacisz BLIK-iem, kartą albo Apple Pay. Bezpłatne odwołanie do ${tutor.cancellationWindowH} h przed lekcją.`}
          </AppText>
          <Button
            title={direct || price === 0 || effectiveKind === 'from_package' || (walletCovers && useWallet) ? 'Zarezerwuj' : 'Zarezerwuj i zapłać'}
            loading={submitting}
            disabled={!start}
            onPress={book}
          />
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
