import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { isoToLocal } from '@/lib/dates';
import { sunTimes } from '@/lib/sun';
import { THEME_LABELS, useThemeMode, type ThemeMode } from '@/lib/theme-mode';

/** Motyw: jak w telefonie, jasny, ciemny albo według pory dnia (ciemny od zachodu do wschodu słońca). */
export default function AppearanceScreen() {
  const c = useColors();
  const { mode, setMode } = useThemeMode();
  const sun = sunTimes(new Date());
  const time = (d: Date) => isoToLocal(d.toISOString()).time;
  const options: { value: ThemeMode; description: string }[] = [
    { value: 'system', description: 'Zmienia się razem z ustawieniem telefonu' },
    { value: 'light', description: 'Zawsze jasne tło' },
    { value: 'dark', description: 'Zawsze ciemne tło' },
    { value: 'sun', description: `Ciemny od zachodu słońca (dziś ${time(sun.sunset)}) do wschodu (${time(sun.sunrise)})` },
  ];
  return (
    <Screen>
      <Card>
        <View style={[styles.list, { borderColor: c.border }]}>
          {options.map((o, i) => {
            const selected = mode === o.value;
            return (
              <Pressable
                key={o.value}
                onPress={() => setMode(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [styles.option, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.7 }]}
              >
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: selected ? '600' : '400' }}>{THEME_LABELS[o.value]}</AppText>
                  <AppText variant="muted">{o.description}</AppText>
                </View>
                <View style={[styles.radio, { borderColor: selected ? c.primary : c.border }]}>
                  {selected && <View style={[styles.radioDot, { backgroundColor: c.primary }]} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md, paddingHorizontal: Spacing.md },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
});
