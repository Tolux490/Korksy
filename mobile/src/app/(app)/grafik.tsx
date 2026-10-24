import type { ScheduleData, TutorProfileData } from '@korki/api-types';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { Icon } from '@/components/icon';
import { DatePickerField, TimePickerField } from '@/components/picker-field';
import { AppText, Button, Card, Chip, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiDelete, apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { addDays, localToday, longDate, parseDate, parseTime, plDate } from '@/lib/dates';

const WEEKDAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

async function send(run: () => Promise<{ message: string }>, onDone: () => void) {
  try {
    const res = await run();
    Alert.alert('Gotowe', res.message);
    onDone();
  } catch (e) {
    Alert.alert('Nie udało się', errorMessage(e));
  }
}

/** Grafik korepetytora: godziny pracy, urlopy i blokady, kalendarz Google / Apple, zasady rezerwacji (jak na stronie). */
export default function ScheduleScreen() {
  const { data, error, refreshing, reload } = useApi<ScheduleData>('/api/v1/tutor/schedule');
  const { data: profile, reload: reloadProfile } = useApi<TutorProfileData>('/api/v1/tutor/profile');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data || !profile) return <Loading />;
  const refresh = () => {
    reload();
    reloadProfile();
  };

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <RulesCard rules={data.rules} onChange={refresh} />
      <ExceptionsCard exceptions={data.exceptions} onChange={refresh} />
      <CalendarsCard calendars={data.calendars} onChange={refresh} />
      <SettingsCard profile={profile} onChange={refresh} />
    </Screen>
  );
}

/** Godziny pracy: stuknięcie w przedział wpisuje go do formularza i pozwala zmienić dzień i godziny albo go usunąć. */
function RulesCard({ rules, onChange }: { rules: ScheduleData['rules']; onChange: () => void }) {
  const [editing, setEditing] = useState<ScheduleData['rules'][number] | null>(null);
  const [weekday, setWeekday] = useState(1);
  const [start, setStart] = useState('16:00');
  const [end, setEnd] = useState('20:00');

  const edit = (r: ScheduleData['rules'][number]) => {
    setEditing(r);
    setWeekday(r.weekday);
    setStart(r.start);
    setEnd(r.end);
  };
  const reset = () => {
    setEditing(null);
    setStart('16:00');
    setEnd('20:00');
  };
  const done = () => {
    reset();
    onChange();
  };
  const [from, to] = [parseTime(start), parseTime(end)];

  return (
    <Card>
      <AppText variant="heading">Godziny pracy (co tydzień)</AppText>
      {rules.length > 0 && <AppText variant="muted">Stuknij godziny, żeby je zmienić.</AppText>}
      {WEEKDAYS.map((name, i) => {
        const day = rules.filter((r) => r.weekday === i + 1);
        if (!day.length) return null;
        return (
          <View key={name} style={styles.line}>
            <AppText variant="small" style={{ width: 100 }}>
              {name}
            </AppText>
            <View style={styles.wrap}>
              {day.map((r) => (
                <Chip key={r.id} label={`${r.start}–${r.end}`} selected={editing?.id === r.id} onPress={() => edit(r)} />
              ))}
            </View>
          </View>
        );
      })}
      {rules.length === 0 && <AppText variant="muted">Dodaj godziny, w których przyjmujesz lekcje.</AppText>}
      <AppText variant="label">{editing ? `Zmień: ${WEEKDAYS[editing.weekday - 1]}, ${editing.start}–${editing.end}` : 'Dodaj przedział'}</AppText>
      <View style={styles.wrap}>
        {WEEKDAYS.map((name, i) => (
          <Chip key={name} label={name.slice(0, 3)} selected={weekday === i + 1} onPress={() => setWeekday(i + 1)} />
        ))}
      </View>
      <View style={styles.pair}>
        <View style={{ flex: 1 }}>
          <TimePickerField label="Od" value={start} onChange={setStart} />
        </View>
        <View style={{ flex: 1 }}>
          <TimePickerField label="Do" value={end} onChange={setEnd} />
        </View>
      </View>
      {editing ? (
        <>
          <Button
            title="Zapisz zmiany"
            disabled={!from || !to}
            onPress={() => send(() => apiPut('/api/v1/tutor/schedule', { ruleId: editing.id, weekday, start: from, end: to }), done)}
          />
          <Button
            variant="ghost"
            title="Usuń ten przedział"
            onPress={() =>
              Alert.alert('Usunąć przedział?', `${WEEKDAYS[editing.weekday - 1]}, ${editing.start}–${editing.end}`, [
                { text: 'Anuluj', style: 'cancel' },
                { text: 'Usuń', style: 'destructive', onPress: () => send(() => apiDelete('/api/v1/tutor/schedule', { ruleId: editing.id }), done) },
              ])
            }
          />
          <Button variant="ghost" title="Anuluj" onPress={reset} />
        </>
      ) : (
        <Button
          title="Dodaj godziny"
          disabled={!from || !to}
          onPress={() => send(() => apiPost('/api/v1/tutor/schedule', { add: 'rule', weekday, start: from, end: to }), onChange)}
        />
      )}
    </Card>
  );
}

type Kind = 'urlop' | 'blokada' | 'dodatkowe';
/** Pozycja na liście: urlop zebrany w zakres kolejnych dni (w bazie jest wiersz na każdy dzień) albo jedna blokada / dodatkowe godziny. */
type ExceptionItem = { ids: string[]; kind: Kind; from: string; to: string; start: string | null; end: string | null };

function groupExceptions(exceptions: ScheduleData['exceptions']): ExceptionItem[] {
  const items: ExceptionItem[] = [];
  for (const e of [...exceptions].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? ''))) {
    const kind: Kind = e.type === 'extra' ? 'dodatkowe' : e.start ? 'blokada' : 'urlop';
    const last = items[items.length - 1];
    if (kind === 'urlop' && last?.kind === 'urlop' && addDays(last.to, 1) === e.date) {
      last.ids.push(e.id);
      last.to = e.date;
    } else {
      items.push({ ids: [e.id], kind, from: e.date, to: e.date, start: e.start, end: e.end });
    }
  }
  return items;
}

const describe = (x: ExceptionItem) =>
  x.kind === 'urlop'
    ? x.from === x.to
      ? `Urlop: ${longDate(x.from)}`
      : `Urlop: ${longDate(x.from)} – ${longDate(x.to)}`
    : `${x.kind === 'blokada' ? 'Blokada' : 'Dodatkowe godziny'}: ${longDate(x.from)}, ${x.start}–${x.end}`;

/** Urlopy, blokady i dodatkowe godziny: stuknięcie w pozycję otwiera ją do zmiany (albo usunięcia). */
function ExceptionsCard({ exceptions, onChange }: { exceptions: ScheduleData['exceptions']; onChange: () => void }) {
  const c = useColors();
  const [editing, setEditing] = useState<ExceptionItem | null>(null);
  const [kind, setKind] = useState<Kind>('urlop');
  const [from, setFrom] = useState(plDate(localToday()));
  const [to, setTo] = useState(plDate(localToday()));
  const [start, setStart] = useState('16:00');
  const [end, setEnd] = useState('18:00');
  const [dateFrom, dateTo, timeStart, timeEnd] = [parseDate(from), parseDate(to), parseTime(start), parseTime(end)];
  const valid = kind === 'urlop' ? !!dateFrom && !!dateTo : !!dateFrom && !!timeStart && !!timeEnd;
  const items = groupExceptions(exceptions);

  const edit = (x: ExceptionItem) => {
    setEditing(x);
    setKind(x.kind);
    setFrom(plDate(x.from));
    setTo(plDate(x.to));
    setStart(x.start ?? '16:00');
    setEnd(x.end ?? '18:00');
  };
  const reset = () => {
    setEditing(null);
    setFrom(plDate(localToday()));
    setTo(plDate(localToday()));
  };
  const done = () => {
    reset();
    onChange();
  };
  const fields = kind === 'urlop' ? { kind, from: dateFrom, to: dateTo } : { kind, date: dateFrom, start: timeStart, end: timeEnd };

  return (
    <Card>
      <AppText variant="heading">Urlopy i zmiany</AppText>
      {items.length === 0 && <AppText variant="muted">Brak urlopów i zmian w grafiku.</AppText>}
      {items.map((x) => (
        <Pressable
          key={x.ids[0]}
          onPress={() => edit(x)}
          accessibilityRole="button"
          accessibilityLabel={`Zmień: ${describe(x)}`}
          style={({ pressed }) => [
            styles.exception,
            { borderColor: editing?.ids[0] === x.ids[0] ? c.primary : c.border },
            pressed && { opacity: 0.7 },
          ]}
        >
          <AppText variant="small" style={{ flex: 1 }}>
            {describe(x)}
          </AppText>
          <Icon name={{ ios: 'pencil', md: 'edit' }} size={14} color={c.textMuted} />
        </Pressable>
      ))}
      <AppText variant="label">{editing ? 'Zmień' : 'Dodaj'}</AppText>
      <View style={styles.wrap}>
        <Chip label="Urlop (całe dni)" selected={kind === 'urlop'} onPress={() => setKind('urlop')} />
        <Chip label="Blokada godzin" selected={kind === 'blokada'} onPress={() => setKind('blokada')} />
        <Chip label="Dodatkowe godziny" selected={kind === 'dodatkowe'} onPress={() => setKind('dodatkowe')} />
      </View>
      {kind === 'urlop' ? (
        <>
          <DatePickerField label="Od" value={from} onChange={setFrom} />
          <DatePickerField label="Do (włącznie)" value={to} onChange={setTo} />
        </>
      ) : (
        <>
          <DatePickerField label="Dzień" value={from} onChange={setFrom} />
          <View style={styles.pair}>
            <View style={{ flex: 1 }}>
              <TimePickerField label="Od" value={start} onChange={setStart} />
            </View>
            <View style={{ flex: 1 }}>
              <TimePickerField label="Do" value={end} onChange={setEnd} />
            </View>
          </View>
        </>
      )}
      <AppText variant="muted">Zmiana nie odwołuje zarezerwowanych lekcji. Jeśli nie możesz ich poprowadzić, odwołaj je, a uczeń dostanie pełny zwrot.</AppText>
      {editing ? (
        <>
          <Button
            title="Zapisz zmiany"
            disabled={!valid}
            onPress={() => send(() => apiPut('/api/v1/tutor/schedule', { exceptionIds: editing.ids, ...fields }), done)}
          />
          <Button
            variant="ghost"
            title="Usuń"
            onPress={() =>
              Alert.alert('Usunąć?', describe(editing), [
                { text: 'Anuluj', style: 'cancel' },
                { text: 'Usuń', style: 'destructive', onPress: () => send(() => apiDelete('/api/v1/tutor/schedule', { exceptionIds: editing.ids }), done) },
              ])
            }
          />
          <Button variant="ghost" title="Anuluj" onPress={reset} />
        </>
      ) : (
        <Button title="Zapisz" disabled={!valid} onPress={() => send(() => apiPost('/api/v1/tutor/schedule', { add: 'exception', ...fields }), onChange)} />
      )}
    </Card>
  );
}

function CalendarsCard({ calendars, onChange }: { calendars: ScheduleData['calendars']; onChange: () => void }) {
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <AppText variant="heading">Twój kalendarz blokuje terminy</AppText>
      <AppText variant="muted">
        Podepnij prywatny link iCal z Google, Apple albo Outlook. Godziny, w których masz coś zaplanowanego, znikną z wolnych terminów (co 15 minut).
        Widzimy tylko godziny zajętości.
      </AppText>
      {calendars.map((cal) => (
        <View key={cal.id} style={styles.line}>
          <View style={{ flex: 1 }}>
            <AppText variant="small">{cal.label}</AppText>
            <AppText variant="muted">{cal.lastError ? `Błąd: ${cal.lastError}` : cal.lastSynced ? `${cal.busyCount} zajętych terminów · ${cal.lastSynced}` : 'czeka na synchronizację'}</AppText>
          </View>
          <Button size="sm" variant="ghost" title="Odłącz" onPress={() => send(() => apiDelete('/api/v1/tutor/calendars', { id: cal.id }), onChange)} />
        </View>
      ))}
      {calendars.length > 0 && <Button size="sm" variant="outline" title="Synchronizuj teraz" onPress={() => send(() => apiPut('/api/v1/tutor/calendars', {}), onChange)} />}
      {calendars.length < 3 && (
        <>
          <Field label="Prywatny link do kalendarza (iCal)" value={url} onChangeText={setUrl} placeholder="https://… albo webcal://…" />
          <Field label="Nazwa (opcjonalnie)" value={label} onChangeText={setLabel} placeholder="np. Google prywatny" />
          <Button
            title={busy ? 'Sprawdzanie kalendarza…' : 'Podepnij kalendarz'}
            disabled={!url.trim() || busy}
            onPress={async () => {
              setBusy(true);
              await send(() => apiPost('/api/v1/tutor/calendars', { url, label }), () => {
                setUrl('');
                setLabel('');
                onChange();
              });
              setBusy(false);
            }}
          />
          <AppText variant="muted">
            Google: kalendarz w przeglądarce na komputerze → Ustawienia → Integracja kalendarza → Adres prywatny w formacie iCal. Apple: udostępnij kalendarz jako
            publiczny i skopiuj link webcal://.
          </AppText>
        </>
      )}
    </Card>
  );
}

function SettingsCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const c = useColors();
  const [buffer, setBuffer] = useState(profile.bufferMin);
  const [notice, setNotice] = useState(profile.minNoticeH);
  const [step, setStep] = useState(profile.slotStepMin);
  const [window, setWindow] = useState(profile.cancellationWindowH);
  const [trial, setTrial] = useState(profile.trialPricePct === null ? 'none' : String(profile.trialPricePct));
  const [vacation, setVacation] = useState(profile.vacationMode);

  // dwie sekcje profilu, jeden komunikat
  const save = () =>
    send(async () => {
      await apiPut('/api/v1/tutor/profile', { section: 'calendar', bufferMin: buffer, minNoticeH: notice, slotStepMin: step });
      return apiPut<{ message: string }>('/api/v1/tutor/profile', { section: 'rules', cancellationWindowH: window, trial, vacationMode: vacation });
    }, onChange);

  const choice = <T extends string | number>(value: T, set: (v: T) => void, options: { value: T; label: string }[]) => (
    <View style={styles.wrap}>
      {options.map((o) => (
        <Chip key={String(o.value)} label={o.label} selected={value === o.value} onPress={() => set(o.value)} />
      ))}
    </View>
  );

  return (
    <Card>
      <AppText variant="heading">Zasady rezerwacji</AppText>
      <AppText variant="label">Bezpłatne odwołanie do</AppText>
      {choice(window, setWindow, [12, 24, 48].map((h) => ({ value: h, label: `${h} h przed` })))}
      <AppText variant="label">Pierwsza lekcja z nowym uczniem</AppText>
      {choice(trial, setTrial, [
        { value: 'none', label: 'Bez zniżki' },
        { value: '0', label: 'Gratis' },
        { value: '50', label: '50% ceny' },
        { value: '100', label: 'Pełna cena' },
      ])}
      <AppText variant="label">Przerwa między lekcjami</AppText>
      {choice(buffer, setBuffer, [0, 10, 15, 30].map((m) => ({ value: m, label: m ? `${m} min` : 'bez przerwy' })))}
      <AppText variant="label">Rezerwacja najpóźniej</AppText>
      {choice(notice, setNotice, [2, 6, 12, 24, 48].map((h) => ({ value: h, label: `${h} h przed` })))}
      <AppText variant="label">Godziny startu co</AppText>
      {choice(step, setStep, [15, 30].map((m) => ({ value: m, label: `${m} min` })))}
      <View style={styles.line}>
        <Switch value={vacation} onValueChange={setVacation} />
        <AppText variant="small" style={{ flex: 1, color: vacation ? c.destructive : c.text }}>
          Tryb wakacyjny: ukryj profil w wyszukiwarce
        </AppText>
      </View>
      <Button title="Zapisz zasady" onPress={save} />
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
  exception: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md },
});
