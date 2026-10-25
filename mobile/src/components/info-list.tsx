import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Radius, Spacing, useColors } from '@/constants/theme';

/** Lista informacji jak w Fiverr: wiersze z ikoną, małą etykietą i wartością, oddzielone kreską. */
export function InfoList({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>{children}</View>;
}

export function InfoRow({
  icon,
  label,
  value,
  first,
  onPress,
  numberOfLines,
  right,
  destructive,
}: {
  icon?: IconName;
  label: string;
  value: string;
  first?: boolean;
  onPress?: () => void;
  numberOfLines?: number;
  /** np. przełącznik zamiast strzałki */
  right?: ReactNode;
  destructive?: boolean;
}) {
  const c = useColors();
  const body = (
    <>
      {icon && <Icon name={icon} size={22} color={destructive ? c.destructive : c.textMuted} />}
      <View style={[styles.body, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
        <View style={{ flex: 1, gap: 2 }}>
          {label ? <Text style={[styles.label, { color: c.textMuted }]}>{label}</Text> : null}
          <Text style={[styles.value, { color: destructive ? c.destructive : c.text }]} numberOfLines={numberOfLines}>
            {value}
          </Text>
        </View>
        {right ?? (onPress && !destructive && <Icon name={{ ios: 'chevron.right', md: 'chevron_right' }} size={14} color={c.textMuted} />)}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.muted }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.xl, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingLeft: Spacing.lg },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 12, paddingRight: Spacing.lg },
  label: { fontSize: 13 },
  value: { fontSize: 16, fontWeight: '600' },
});
