import type { ApiRole } from '@korki/api-types';
import { TabList, TabSlot, Tabs, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';

import { Radius, Spacing, useColors } from '@/constants/theme';
import { useBadges } from '@/lib/badges';

import { tabLabels, tabVisible } from './tab-labels';

/** W przeglądarce nie ma natywnego paska zakładek: prosty pasek na dole (tylko do podglądu podczas pracy). */
export function AppTabs({ role }: { role: ApiRole }) {
  const c = useColors();
  const { badges } = useBadges();
  const labels = tabLabels(role);
  const visible = tabVisible(role);
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList style={[styles.bar, { borderColor: c.border, backgroundColor: c.background }]}>
        <TabTrigger name="index" href="/" asChild>
          <TabButton>{labels.index}</TabButton>
        </TabTrigger>
        <TabTrigger name="szukaj" href="/szukaj" asChild style={visible.szukaj ? undefined : { display: 'none' }}>
          <TabButton>{labels.szukaj}</TabButton>
        </TabTrigger>
        <TabTrigger name="wiadomosci" href="/wiadomosci" asChild style={visible.wiadomosci ? undefined : { display: 'none' }}>
          <TabButton>{badges.messages ? `${labels.wiadomosci} (${badges.messages})` : labels.wiadomosci}</TabButton>
        </TabTrigger>
        <TabTrigger name="konto" href="/konto" asChild>
          <TabButton>{badges.notifications ? `${labels.konto} (${badges.notifications})` : labels.konto}</TabButton>
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const c = useColors();
  return (
    <Pressable {...(props as PressableProps)} style={[styles.button, (props as { style?: object }).style]}>
      <View style={[styles.pill, isFocused && { backgroundColor: c.muted }]}>
        <Text style={{ color: isFocused ? c.text : c.textMuted, fontWeight: isFocused ? '600' : '400' }}>{children}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.sm },
  button: { flex: 1, alignItems: 'center' },
  pill: { paddingHorizontal: Spacing.md, paddingVertical: 6, borderRadius: Radius.full },
});
