import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
  Animated,
  type DimensionValue,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
  skeleton: { flex: 1, padding: Spacing.lg },
  skeletonCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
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
  chip: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: '500' },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 46, fontSize: 16 },
  inputMulti: { minHeight: 90, paddingTop: Spacing.md, textAlignVertical: 'top' },
  screen: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 48 },
});

/** Przycisk-wybór (przedmiot, dzień, godzina, długość). */
export function Chip({ label, selected, onPress, disabled }: { label: string; selected?: boolean; onPress: () => void; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primary : c.card, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? c.primaryText : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  hint,
  keyboardType,
  onBlur,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  hint?: string;
  keyboardType?: TextInputProps['keyboardType'];
  onBlur?: () => void;
}) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        multiline={multiline}
        keyboardType={keyboardType}
        onBlur={onBlur}
        style={[styles.input, multiline && styles.inputMulti, { borderColor: c.border, color: c.text, backgroundColor: c.card }]}
      />
      {hint && <AppText variant="muted">{hint}</AppText>}
    </View>
  );
}

/** Ekran z przewijaniem i odświeżaniem przeciągnięciem w dół. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  edges,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ('top' | 'bottom')[];
}) {
  const c = useColors();
  return (
    <SafeAreaView edges={edges ?? []} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card>
      <AppText>{message}</AppText>
      {onRetry && <Button size="sm" variant="outline" title="Spróbuj ponownie" onPress={onRetry} />}
    </Card>
  );
}

/** Ładowanie ekranu: pulsujące szare zarysy kart zamiast kręcącego się kółka. */
export function Loading({ rows = 4 }: { rows?: number }) {
  const c = useColors();
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const bar = (width: DimensionValue, height = 12) => <View style={{ width, height, borderRadius: 6, backgroundColor: c.muted }} />;
  return (
    <View style={[styles.skeleton, { backgroundColor: c.background }]} accessibilityLabel="Ładowanie" accessibilityRole="progressbar">
      <Animated.View style={{ opacity: pulse, gap: Spacing.md }}>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={[styles.skeletonCard, { borderColor: c.border, backgroundColor: c.card }]}>
            {bar(i % 2 ? "45%" : "60%", 16)}
            {bar("90%")}
            {bar("70%")}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}
