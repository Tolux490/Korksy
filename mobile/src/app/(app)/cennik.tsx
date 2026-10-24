import type { LessonMode, TutorProfileData } from '@korki/api-types';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AppText, Button, Card, Chip, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiDelete, apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { pln } from '@/lib/dates';

const MODES: { value: LessonMode; label: string }[] = [
  { value: 'online', label: 'Online' },
  { value: 'at_tutor', label: 'U mnie' },
  { value: 'at_student', label: 'U ucznia' },
];

async function send(run: () => Promise<{ message: string }>, onDone: () => void) {
  try {
    const res = await run();
    Alert.alert('Gotowe', res.message);
    onDone();
  } catch (e) {
    Alert.alert('Nie udało się', errorMessage(e));
  }
}

/** Przedmioty i ceny korepetytora (osobno od profilu, jak cennik). */
export default function PricesScreen() {
  const { data, error, refreshing, reload } = useApi<TutorProfileData>('/api/v1/tutor/profile');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <OfferingsCard profile={data} onChange={reload} />
    </Screen>
  );
}

type Offering = TutorProfileData['offerings'][number];

/** Grosze na złote do pola: 7500 -> "75", 7950 -> "79,50". */
const zloty = (grosze: number | null) => (grosze == null ? '' : grosze % 100 === 0 ? String(grosze / 100) : (grosze / 100).toFixed(2).replace('.', ','));

function OfferingsCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const c = useColors();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const done = () => {
    setAdding(false);
    setEditing(null);
    onChange();
  };

  return (
    <Card>
      {profile.offerings.length === 0 ? (
        <AppText variant="muted">Dodaj co najmniej jeden przedmiot z ceną.</AppText>
      ) : (
        <AppText variant="muted">Stuknij przedmiot, żeby zmienić ceny, poziomy albo formę zajęć.</AppText>
      )}
      {profile.offerings.map((o) =>
        editing === o.id ? (
          <View key={o.id} style={[styles.editBox, { borderColor: c.border }]}>
            <OfferingForm profile={profile} initial={o} onDone={done} onCancel={() => setEditing(null)} />
          </View>
        ) : (
          <Pressable
            key={o.id}
            onPress={() => {
              setAdding(false);
              setEditing(o.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Zmień: ${o.subject}`}
            style={({ pressed }) => [styles.offering, pressed && { opacity: 0.7 }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontWeight: '600' }}>{o.subject}</AppText>
              <AppText variant="small">
                {[o.price45 && `45 min ${pln(o.price45)}`, o.price60 && `60 min ${pln(o.price60)}`, o.price90 && `90 min ${pln(o.price90)}`].filter(Boolean).join(' · ')}
              </AppText>
              <AppText variant="muted">
                {o.modes.map((m) => MODES.find((x) => x.value === m)?.label).join(', ')} · pakiety: -{o.package4}% / -{o.package8}%
              </AppText>
            </View>
            <View style={[styles.edit, { backgroundColor: c.muted }]}>
              <Icon name={{ ios: 'pencil', md: 'edit' }} size={15} color={c.text} />
            </View>
          </Pressable>
        ),
      )}
      {adding ? (
        <OfferingForm profile={profile} onDone={done} onCancel={() => setAdding(false)} />
      ) : (
        <Button
          variant="outline"
          title="Dodaj przedmiot"
          onPress={() => {
            setEditing(null);
            setAdding(true);
          }}
        />
      )}
    </Card>
  );
}

/** Nowy przedmiot albo zmiana istniejącego (`initial`): przedmiot zostaje, reszta do zmiany. */
function OfferingForm({ profile, initial, onDone, onCancel }: { profile: TutorProfileData; initial?: Offering; onDone: () => void; onCancel: () => void }) {
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [levels, setLevels] = useState<string[]>(initial?.levels ?? []);
  const [modes, setModes] = useState<LessonMode[]>(initial?.modes ?? ['online']);
  const [price45, setPrice45] = useState(zloty(initial?.price45 ?? null));
  const [price60, setPrice60] = useState(zloty(initial?.price60 ?? null));
  const [price90, setPrice90] = useState(zloty(initial?.price90 ?? null));
  const [package4, setPackage4] = useState(initial?.package4 ?? 5);
  const [package8, setPackage8] = useState(initial?.package8 ?? 10);
  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const taken = new Set(profile.offerings.map((o) => o.subject));
  // rabat ustawiony kiedyś na stronie spoza listy też musi być widoczny
  const options = (base: number[], current: number) => [...new Set([...base, current])].sort((x, y) => x - y);
  const fields = { levels, modes, price45, price60, price90, package4, package8 };

  return (
    <View style={{ gap: Spacing.md }}>
      {initial ? (
        <AppText variant="heading">{initial.subject}</AppText>
      ) : (
        <>
          <AppText variant="label">Przedmiot</AppText>
          <View style={styles.wrap}>
            {profile.subjects
              .filter((s) => !taken.has(s.name))
              .map((s) => (
                <Chip key={s.id} label={s.name} selected={subjectId === s.id} onPress={() => setSubjectId(s.id)} />
              ))}
          </View>
        </>
      )}
      <AppText variant="label">Poziomy</AppText>
      <View style={styles.wrap}>
        {profile.levels.map((l) => (
          <Chip key={l.value} label={l.label} selected={levels.includes(l.value)} onPress={() => setLevels(toggle(levels, l.value))} />
        ))}
      </View>
      <AppText variant="label">Forma</AppText>
      <View style={styles.wrap}>
        {MODES.map((m) => (
          <Chip key={m.value} label={m.label} selected={modes.includes(m.value)} onPress={() => setModes(toggle(modes, m.value))} />
        ))}
      </View>
      <View style={styles.pair}>
        <View style={{ flex: 1 }}>
          <Field label="45 min (zł)" value={price45} onChangeText={setPrice45} placeholder="—" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="60 min (zł)" value={price60} onChangeText={setPrice60} placeholder="np. 80" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="90 min (zł)" value={price90} onChangeText={setPrice90} placeholder="—" keyboardType="decimal-pad" />
        </View>
      </View>
      <AppText variant="label">Rabat za pakiet 4 / 8 lekcji</AppText>
      <View style={styles.wrap}>
        {options([0, 5, 10], package4).map((p) => (
          <Chip key={`4-${p}`} label={`4 lekcje: -${p}%`} selected={package4 === p} onPress={() => setPackage4(p)} />
        ))}
      </View>
      <View style={styles.wrap}>
        {options([0, 10, 15], package8).map((p) => (
          <Chip key={`8-${p}`} label={`8 lekcji: -${p}%`} selected={package8 === p} onPress={() => setPackage8(p)} />
        ))}
      </View>
      {initial && (
        <AppText variant="muted">Nowe ceny dotyczą kolejnych rezerwacji. Zarezerwowane lekcje i kupione pakiety zostają po starej cenie.</AppText>
      )}
      <Button
        title={initial ? 'Zapisz zmiany' : 'Dodaj'}
        disabled={(!initial && !subjectId) || !levels.length || !modes.length || !(price45 || price60 || price90)}
        onPress={() =>
          send(
            () => (initial ? apiPut(`/api/v1/tutor/offerings/${initial.id}`, fields) : apiPost('/api/v1/tutor/offerings', { subjectId, ...fields })),
            onDone,
          )
        }
      />
      {initial && (
        <Button
          variant="ghost"
          title="Usuń przedmiot"
          onPress={() =>
            Alert.alert('Usunąć przedmiot?', `${initial.subject} zniknie z Twojego profilu.`, [
              { text: 'Anuluj', style: 'cancel' },
              { text: 'Usuń', style: 'destructive', onPress: () => send(() => apiDelete(`/api/v1/tutor/offerings/${initial.id}`, {}), onDone) },
            ])
          }
        />
      )}
      <Button variant="ghost" title="Anuluj" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
  offering: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  edit: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  editBox: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md },
});
