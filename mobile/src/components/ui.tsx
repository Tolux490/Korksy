import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { Radius, Spacing, useColors } from '@/constants/theme';

type TextVariant = 'title' | 'heading' | 'body' | 'small' | 'muted' | 'label';

export function AppText({ variant = 'body', style, children, numberOfLines }: { variant?: TextVariant; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number }) {
  const c = useColors();
  return (
    <Text numberOfLines={numberOfLines} style={[styles[variant], { color: variant === 'muted' || variant === 'label' ? c.textMuted : c.text }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  size = 'md',
  accessibilityLabel,
}: {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  size?: 'sm' | 'md';
}) {
  const c = useColors();
  const bg = variant === 'primary' ? c.primary : 'transparent';
  const fg = variant === 'primary' ? c.primaryText : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        { backgroundColor: bg, borderColor: variant === 'outline' ? c.border : bg, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text style={[styles.buttonText, size === 'sm' && styles.buttonTextSm, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone }: { label: string; tone: 'default' | 'secondary' | 'destructive' | 'outline' }) {
  const c = useColors();
  const bg = tone === 'default' ? c.primary : tone === 'destructive' ? c.destructiveSoft : tone === 'secondary' ? c.muted : 'transparent';
  const fg = tone === 'default' ? c.primaryText : tone === 'destructive' ? c.destructive : c.text;
  return (
    <View style={[styles.badge, { backgroundColor: bg, borderColor: tone === 'outline' ? c.border : bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  muted: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '500' },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    minHeight: 46,
  },
  buttonSm: { minHeight: 36, paddingHorizontal: Spacing.md, borderRadius: Radius.sm },
  buttonText: { fontSize: 15, fontWeight: '600' },
  buttonTextSm: { fontSize: 13 },
  badge: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: '500' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, gap: Spacing.md },
});
