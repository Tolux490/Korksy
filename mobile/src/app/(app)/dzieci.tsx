import type { ChildItem } from '@korki/api-types';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBox, Field, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiDelete, apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Poziomy jak na stronie (src/lib/levels.ts). */
const LEVELS = [
  { value: 'kl_1_3', label: 'Klasy 1–3' },
  { value: 'kl_4_8', label: 'Klasy 4–8' },
  { value: 'egzamin_8', label: 'Egzamin ósmoklasisty' },
  { value: 'liceum', label: 'Liceum / technikum' },
  { value: 'matura_podst', label: 'Matura podstawowa' },
  { value: 'matura_rozsz', label: 'Matura rozszerzona' },
  { value: 'studia', label: 'Studia' },
  { value: 'dorosli', label: 'Dorośli' },
];

/** Profile dzieci rodzica (jak /panel/dzieci): imię, poziom, cele dla korepetytora. Uczeń 18+ edytuje swój profil. */
export default function ChildrenScreen() {
  const { user } = useSession();
  const { data, error, refreshing, reload } = useApi<ChildItem[]>('/api/v1/students');
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const parent = user?.role === 'parent';

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <AppText variant="muted">
        {parent
          ? 'Podajemy korepetytorowi tylko imię, poziom i to, co tu wpiszesz. Bez nazwiska, szkoły i daty urodzenia.'
          : 'Te informacje zobaczy korepetytor przed lekcją.'}
      </AppText>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data?.map((child) =>
        editing === child.id ? (
          <ChildForm key={child.id} child={child} onDone={() => { setEditing(null); reload(); }} canDelete={parent} />
        ) : (
          <Card key={child.id}>
            <AppText variant="heading">{child.firstName}</AppText>
            <AppText variant="muted">{child.level}</AppText>
            {child.goals && <AppText variant="small">Cele: {child.goals}</AppText>}
            <Button size="sm" variant="outline" title="Edytuj" onPress={() => setEditing(child.id)} />
          </Card>
        ),
      )}
      {parent &&
        (editing === 'new' ? (
          <ChildForm onDone={() => { setEditing(null); reload(); }} canDelete={false} />
        ) : (
          <Button title="Dodaj dziecko" onPress={() => setEditing('new')} />
        ))}
    </Screen>
  );
}

function ChildForm({ child, onDone, canDelete }: { child?: ChildItem; onDone: () => void; canDelete: boolean }) {
  const [firstName, setFirstName] = useState(child?.firstName ?? '');
  const [level, setLevel] = useState(child?.levelValue ?? '');
  const [goals, setGoals] = useState(child?.goals ?? '');
  const [notes, setNotes] = useState(child?.notes ?? '');
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<{ message: string }>) {
    setBusy(true);
    try {
      const res = await action();
      Alert.alert('Gotowe', res.message);
      onDone();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const body = { firstName, level, goals, notes };
  return (
    <Card>
      <AppText variant="heading">{child ? `Edycja: ${child.firstName}` : 'Nowe dziecko'}</AppText>
      <Field label="Imię" value={firstName} onChangeText={setFirstName} />
      <View style={{ gap: 6 }}>
        <AppText variant="label">Poziom</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>
          {LEVELS.map((l) => (
            <Chip key={l.value} label={l.label} selected={level === l.value} onPress={() => setLevel(l.value)} />
          ))}
        </View>
      </View>
      <Field label="Cele (opcjonalnie)" value={goals} onChangeText={setGoals} multiline placeholder="np. poprawić ocenę z matematyki, przygotować do egzaminu" />
      <Field label="Uwagi dla korepetytora (opcjonalnie)" value={notes} onChangeText={setNotes} multiline />
      <Button
        title="Zapisz"
        loading={busy}
        disabled={!firstName.trim() || !level}
        onPress={() => run(() => (child ? apiPut(`/api/v1/students/${child.id}`, body) : apiPost('/api/v1/students', body)))}
      />
      {child && canDelete && (
        <Button
          variant="ghost"
          title="Usuń profil"
          onPress={() =>
            Alert.alert('Usunąć profil?', 'Profil z historią lekcji zostaje, żeby nie zgubić rozliczeń.', [
              { text: 'Anuluj', style: 'cancel' },
              { text: 'Usuń', style: 'destructive', onPress: () => run(() => apiDelete(`/api/v1/students/${child.id}`, {})) },
            ])
          }
        />
      )}
      <Button variant="ghost" title="Anuluj" onPress={onDone} />
    </Card>
  );
}
