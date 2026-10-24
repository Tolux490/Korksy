import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Field } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { hhmm, longDate, parseDate, parseTime, plDate } from '@/lib/dates';
import { useScheme } from '@/lib/theme-mode';

/**
 * Pola daty i godziny z wybierakiem telefonu: na iPhonie kółka pod polem, na Androidzie okno zegara / kalendarza.
 * W przeglądarce (podgląd) zwykłe pole tekstowe, w które wpisuje się np. "13" albo "24.10".
 * Wartości: godzina "HH:MM", data "RRRR-MM-DD".
 */

const toTime = (value: string) => {
  const [h, m] = (parseTime(value) ?? '16:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const toDate = (value: string) => {
  const iso = parseDate(value) ?? new Date().toISOString().slice(0, 10);
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const fromDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function PickerBox({ label, text, open, onPress }: { label: string; text: string; open: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{label}</AppText>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        style={({ pressed }) => [styles.box, { borderColor: open ? c.primary : c.border, backgroundColor: c.card }, pressed && { opacity: 0.7 }]}
      >
        <AppText style={{ fontSize: 16 }}>{text}</AppText>
      </Pressable>
    </View>
  );
}

/** iPhone: kółka w panelu wysuwanym z dołu, na całą szerokość ekranu (w polu obok innego pola się nie mieszczą). */
function IosWheel({
  open,
  title,
  mode,
  value,
  onChange,
  onDone,
}: {
  open: boolean;
  title: string;
  mode: 'time' | 'date';
  value: Date;
  onChange: (d: Date) => void;
  onDone: () => void;
}) {
  const c = useColors();
  const scheme = useScheme();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onDone}>
      <Pressable style={styles.backdrop} onPress={onDone} accessibilityLabel="Zamknij" />
      <View style={[styles.sheet, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={styles.sheetHeader}>
          <AppText variant="heading" style={{ flex: 1 }}>
            {title}
          </AppText>
          <Button size="sm" title="Gotowe" onPress={onDone} />
        </View>
        <DateTimePicker
          mode={mode}
          display="spinner"
          value={value}
          locale="pl-PL"
          minuteInterval={mode === 'time' ? 5 : undefined}
          minimumDate={mode === 'date' ? today : undefined}
          themeVariant={scheme}
          onValueChange={(_, d) => onChange(d)}
          style={{ alignSelf: 'stretch' }}
        />
      </View>
    </Modal>
  );
}

export function TimePickerField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') {
    return (
      <Field
        label={label}
        value={value}
        onChangeText={onChange}
        placeholder="np. 13 albo 13:30"
        keyboardType="numbers-and-punctuation"
        onBlur={() => onChange(parseTime(value) ?? value)}
      />
    );
  }
  const set = (d: Date) => onChange(hhmm(d.getHours() * 60 + d.getMinutes()));
  const press = () =>
    Platform.OS === 'android'
      ? DateTimePickerAndroid.open({ mode: 'time', value: toTime(value), is24Hour: true, onValueChange: (_, d) => set(d) })
      : setOpen((o) => !o);
  return (
    <View style={{ gap: Spacing.sm }}>
      <PickerBox label={label} text={parseTime(value) ?? value} open={open} onPress={press} />
      <IosWheel open={open} title={label} mode="time" value={toTime(value)} onChange={set} onDone={() => setOpen(false)} />
    </View>
  );
}

export function DatePickerField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') {
    return (
      <Field
        label={label}
        value={value}
        onChangeText={onChange}
        placeholder="np. 24.10"
        keyboardType="numbers-and-punctuation"
        onBlur={() => {
          const date = parseDate(value);
          onChange(date ? plDate(date) : value);
        }}
      />
    );
  }
  const set = (d: Date) => onChange(plDate(fromDate(d)));
  const iso = parseDate(value);
  const press = () =>
    Platform.OS === 'android'
      ? DateTimePickerAndroid.open({ mode: 'date', value: toDate(value), minimumDate: new Date(), onValueChange: (_, d) => set(d) })
      : setOpen((o) => !o);
  return (
    <View style={{ gap: Spacing.sm }}>
      <PickerBox label={label} text={iso ? longDate(iso) : value} open={open} onPress={press} />
      <IosWheel open={open} title={label} mode="date" value={toDate(value)} onChange={set} onDone={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.xl * 1.5 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
});
