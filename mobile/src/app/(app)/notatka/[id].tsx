import type { ActionResponse, LessonDetail } from '@korki/api-types';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';

import { AppText, Button, Chip, Field, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPut, errorMessage, useApi } from '@/lib/api';

/** Notatka po lekcji: część dla rodzica (temat, praca domowa, postęp) i prywatna dla korepetytora. */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: lesson } = useApi<LessonDetail>(`/api/v1/lessons/${id}`);
  if (!lesson) return <Loading />;
  return <NoteForm lesson={lesson} />;
}

function NoteForm({ lesson }: { lesson: LessonDetail }) {
  const [form, setForm] = useState({
    topic: lesson.note?.topic ?? '',
    wentWell: lesson.note?.wentWell ?? '',
    toImprove: lesson.note?.toImprove ?? '',
    homework: lesson.note?.homework ?? '',
    privateNote: lesson.privateNote ?? '',
  });
  const [progress, setProgress] = useState<number | null>(lesson.note?.progress ?? null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    setSaving(true);
    try {
      const res = await apiPut<ActionResponse>(`/api/v1/lessons/${lesson.id}/note`, { ...form, progress });
      Alert.alert('Zapisano', res.message);
      router.back();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <AppText variant="muted">
          {lesson.subject} · {lesson.studentName}. Rodzic zobaczy wszystko poza prywatną notatką.
        </AppText>
        <Field label="Temat lekcji" value={form.topic} onChangeText={set('topic')} placeholder="np. Równania kwadratowe" />
        <Field label="Co poszło dobrze" value={form.wentWell} onChangeText={set('wentWell')} multiline />
        <Field label="Nad czym popracować" value={form.toImprove} onChangeText={set('toImprove')} multiline />
        <Field label="Praca domowa" value={form.homework} onChangeText={set('homework')} multiline placeholder="np. Zadania 3–7, str. 54" />
        <View style={{ gap: 6 }}>
          <AppText variant="label">Postęp (1–5)</AppText>
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip key={n} label={String(n)} selected={progress === n} onPress={() => setProgress(progress === n ? null : n)} />
            ))}
          </View>
        </View>
        <Field
          label="Prywatna notatka (tylko dla Ciebie)"
          value={form.privateNote}
          onChangeText={set('privateNote')}
          multiline
          hint="Zobaczysz ją w planie dnia przed następną lekcją z tym uczniem."
        />
        <Button title="Zapisz notatkę" loading={saving} onPress={save} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
