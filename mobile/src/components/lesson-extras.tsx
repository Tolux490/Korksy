import type { ActionResponse, LessonDetail, SlotDay } from '@korki/api-types';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Spacing, useColors } from '@/constants/theme';
import { apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { askForStoreReview } from '@/lib/store-review';
import { dayOfMonth, isoToLocal, shortDateTime, weekdayShort } from '@/lib/dates';

import { AppText, Button, Card, Chip, Field } from './ui';

/** Wspólne wysłanie formularza: komunikat z serwera, odświeżenie lekcji. */
function useSubmit(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  async function submit(run: () => Promise<ActionResponse>) {
    setBusy(true);
    try {
      const res = await run();
      Alert.alert('Gotowe', res.message);
      onDone();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, submit };
}

/** Opinia po odbytej lekcji (tylko płacący, raz na lekcję). */
export function ReviewCard({ lessonId, onDone }: { lessonId: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const { busy, submit } = useSubmit(onDone);
  return (
    <Card>
      <AppText variant="heading">Jak oceniasz lekcję?</AppText>
      <View style={styles.row}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Chip key={n} label={'★'.repeat(n)} selected={rating === n} onPress={() => setRating(n)} />
        ))}
      </View>
      <Field label="Opinia (opcjonalnie)" value={text} onChangeText={setText} multiline placeholder="Co było dobre, co można poprawić?" />
      <Button
        title="Wyślij opinię"
        disabled={rating === 0}
        loading={busy}
        onPress={() =>
          submit(async () => {
            const res = await apiPost<ActionResponse>(`/api/v1/lessons/${lessonId}/review`, { rating, text });
            if (rating === 5) setTimeout(() => void askForStoreReview(), 1500);
            return res;
          })
        }
      />
    </Card>
  );
}

const REASONS = [
  { value: 'tutor_no_show', label: 'Korepetytor nie przyszedł' },
  { value: 'lesson_quality', label: 'Lekcja nie tak, jak ustalono' },
  { value: 'technical', label: 'Problem techniczny' },
  { value: 'other', label: 'Inny powód' },
] as const;

/** Zgłoszenie problemu w ciągu 48 h: wstrzymuje wypłatę, decyzję podejmuje zespół Korki. */
export function DisputeCard({ lessonId, until, onDone }: { lessonId: string; until: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]['value'] | null>(null);
  const [description, setDescription] = useState('');
  const { busy, submit } = useSubmit(onDone);
  const deadline = isoToLocal(until);
  if (!open) {
    return (
      <Button
        variant="ghost"
        title={`Zgłoś problem z lekcją (do ${shortDateTime(deadline.date, deadline.time)})`}
        onPress={() => setOpen(true)}
      />
    );
  }
  return (
    <Card>
      <AppText variant="heading">Zgłoś problem</AppText>
      <AppText variant="muted">Wstrzymamy wypłatę dla korepetytora i sprawdzimy sprawę. Odpowiemy e-mailem.</AppText>
      <View style={styles.row}>
        {REASONS.map((r) => (
          <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
        ))}
      </View>
      <Field label="Co się stało?" value={description} onChangeText={setDescription} multiline placeholder="Opisz krótko (min. 10 znaków)" />
      <Button
        title="Wyślij zgłoszenie"
        disabled={!reason || description.trim().length < 10}
        loading={busy}
        onPress={() => submit(() => apiPost<ActionResponse>(`/api/v1/lessons/${lessonId}/dispute`, { reason, description }))}
      />
    </Card>
  );
}

/** Prośba o nowy termin: wolne terminy korepetytora na tę samą długość lekcji. */
export function RescheduleCard({ lesson, onDone }: { lesson: LessonDetail; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  if (!open || !lesson.tutorSlug) {
    return lesson.tutorSlug ? <Button variant="outline" title="Przenieś na inny termin" onPress={() => setOpen(true)} /> : null;
  }
  return <ReschedulePicker lesson={lesson} onDone={onDone} />;
}

function ReschedulePicker({ lesson, onDone }: { lesson: LessonDetail; onDone: () => void }) {
  const { data: slots } = useApi<SlotDay[]>(`/api/v1/tutors/${lesson.tutorSlug}/slots?duration=${lesson.durationMin}`);
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const { busy, submit } = useSubmit(onDone);
  const selected = slots?.find((d) => d.date === day);
  return (
    <Card>
      <AppText variant="heading">Nowy termin</AppText>
      <AppText variant="muted">Korepetytor musi go zaakceptować. Do tego czasu obowiązuje obecny termin.</AppText>
      {!slots ? (
        <AppText variant="muted">Sprawdzamy wolne terminy…</AppText>
      ) : slots.length === 0 ? (
        <AppText variant="muted">Brak wolnych terminów w najbliższych dwóch tygodniach.</AppText>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hrow}>
          {slots.map((d) => (
            <Chip key={d.date} label={`${weekdayShort(d.date)} ${dayOfMonth(d.date)}`} selected={day === d.date} onPress={() => { setDay(d.date); setStart(null); }} />
          ))}
        </ScrollView>
      )}
      {selected && (
        <View style={styles.row}>
          {selected.slots.map((s) => (
            <Chip key={s.start} label={s.time} selected={start === s.start} onPress={() => setStart(s.start)} />
          ))}
        </View>
      )}
      <Field label="Wiadomość (opcjonalnie)" value={message} onChangeText={setMessage} placeholder="np. Mamy wycieczkę szkolną" />
      <Button
        title="Wyślij prośbę"
        disabled={!start}
        loading={busy}
        onPress={() => submit(() => apiPost<ActionResponse>(`/api/v1/lessons/${lesson.id}/reschedule`, { newStart: start, message }))}
      />
    </Card>
  );
}

/** Korepetytor: prośba rodzica o nowy termin. */
export function RescheduleDecision({ lesson, onDone }: { lesson: LessonDetail; onDone: () => void }) {
  const c = useColors();
  const { busy, submit } = useSubmit(onDone);
  const req = lesson.pendingReschedule!;
  const decide = (accept: boolean) =>
    submit(() => apiPut<ActionResponse>(`/api/v1/lessons/${lesson.id}/reschedule`, { requestId: req.id, accept }));
  return (
    <Card style={{ borderColor: c.primary }}>
      <AppText variant="heading">Prośba o nowy termin</AppText>
      <AppText>{shortDateTime(req.date, req.start)}</AppText>
      {req.message && <AppText variant="muted">„{req.message}”</AppText>}
      <View style={styles.row}>
        <Button title="Akceptuj" loading={busy} onPress={() => decide(true)} />
        <Button variant="outline" title="Odrzuć" disabled={busy} onPress={() => decide(false)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  hrow: { gap: Spacing.sm, paddingRight: Spacing.lg },
});
