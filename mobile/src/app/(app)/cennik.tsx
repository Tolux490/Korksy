import type { LessonMode, TutorProfileData } from '@korki/api-types';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiDelete, apiPost, errorMessage, useApi } from '@/lib/api';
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

function OfferingsCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <Card>
      <AppText variant="heading">Przedmioty i ceny</AppText>
      {profile.offerings.length === 0 && <AppText variant="muted">Dodaj co najmniej jeden przedmiot z ceną.</AppText>}
      {profile.offerings.map((o) => (
        <View key={o.id} style={styles.offering}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontWeight: '600' }}>{o.subject}</AppText>
            <AppText variant="small">
              {[o.price45 && `45 min ${pln(o.price45)}`, o.price60 && `60 min ${pln(o.price60)}`, o.price90 && `90 min ${pln(o.price90)}`].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="muted">
              {o.modes.map((m) => MODES.find((x) => x.value === m)?.label).join(', ')} · pakiety: -{o.package4}% / -{o.package8}%
            </AppText>
          </View>
          <Button
            size="sm"
            variant="ghost"
            title="Usuń"
            onPress={() =>
              Alert.alert('Usunąć przedmiot?', `${o.subject}. Żeby zmienić ceny, usuń i dodaj ponownie.`, [
                { text: 'Anuluj', style: 'cancel' },
                { text: 'Usuń', style: 'destructive', onPress: () => send(() => apiDelete(`/api/v1/tutor/offerings/${o.id}`, {}), onChange) },
              ])
            }
          />
        </View>
      ))}
      {adding ? (
        <OfferingForm profile={profile} onDone={() => { setAdding(false); onChange(); }} onCancel={() => setAdding(false)} />
      ) : (
        <Button variant="outline" title="Dodaj przedmiot" onPress={() => setAdding(true)} />
      )}
    </Card>
  );
}

function OfferingForm({ profile, onDone, onCancel }: { profile: TutorProfileData; onDone: () => void; onCancel: () => void }) {
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [modes, setModes] = useState<LessonMode[]>(['online']);
  const [price45, setPrice45] = useState('');
  const [price60, setPrice60] = useState('');
  const [price90, setPrice90] = useState('');
  const [package4, setPackage4] = useState(5);
  const [package8, setPackage8] = useState(10);
  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const taken = new Set(profile.offerings.map((o) => o.subject));

  return (
    <View style={{ gap: Spacing.md }}>
      <AppText variant="label">Przedmiot</AppText>
      <View style={styles.wrap}>
        {profile.subjects
          .filter((s) => !taken.has(s.name))
          .map((s) => (
            <Chip key={s.id} label={s.name} selected={subjectId === s.id} onPress={() => setSubjectId(s.id)} />
          ))}
      </View>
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
          <Field label="45 min (zł)" value={price45} onChangeText={setPrice45} placeholder="—" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="60 min (zł)" value={price60} onChangeText={setPrice60} placeholder="np. 80" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="90 min (zł)" value={price90} onChangeText={setPrice90} placeholder="—" />
        </View>
      </View>
      <AppText variant="label">Rabat za pakiet 4 / 8 lekcji</AppText>
      <View style={styles.wrap}>
        {[0, 5, 10].map((p) => (
          <Chip key={`4-${p}`} label={`4 lekcje: -${p}%`} selected={package4 === p} onPress={() => setPackage4(p)} />
        ))}
      </View>
      <View style={styles.wrap}>
        {[0, 10, 15].map((p) => (
          <Chip key={`8-${p}`} label={`8 lekcji: -${p}%`} selected={package8 === p} onPress={() => setPackage8(p)} />
        ))}
      </View>
      <Button
        title="Dodaj"
        disabled={!subjectId || !levels.length || !modes.length || !(price45 || price60 || price90)}
        onPress={() => send(() => apiPost('/api/v1/tutor/offerings', { subjectId, levels, modes, price45, price60, price90, package4, package8 }), onDone)}
      />
      <Button variant="ghost" title="Anuluj" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
  offering: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
