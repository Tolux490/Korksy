import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { hueOf, Radius, Spacing, useColors, useHue } from '@/constants/theme';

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
  variant?: 'primary' | 'accent' | 'outline' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  size?: 'sm' | 'md';
}) {
  const c = useColors();
  const bg = variant === 'primary' ? c.primary : variant === 'accent' ? c.accent : 'transparent';
  const fg = variant === 'primary' ? c.primaryText : variant === 'accent' ? c.accentText : c.text;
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
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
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
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.md, marginTop: Spacing.sm },
  sectionTitle: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3, flex: 1 },
  sectionAction: { fontSize: 15, fontWeight: '600' },
  tabsWrap: { borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.lg },
  tabs: { paddingHorizontal: Spacing.lg, gap: Spacing.xl },
  tab: { paddingVertical: Spacing.md, borderBottomWidth: 2.5 },
  tabText: { fontSize: 15 },
  pill: { alignSelf: 'flex-start', borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontSize: 12, fontWeight: '600' },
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

/**
 * Miejsce pod pływającym paskiem zakładek na iPhonie: bez tego koniec listy (np. „Pokaż więcej”) chowa się pod paskiem.
 * Na Androidzie pasek nie zasłania treści (system sam dodaje odstęp).
 */
export function useTabBarInset(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.bottom + 64 : 0;
}

/** Ekran z przewijaniem i odświeżaniem przeciągnięciem w dół. `tabBar`: ekran zakładki (odstęp pod paskiem zakładek). */
export function Screen({
  children,
  refreshing,
  onRefresh,
  edges,
  tabBar,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ('top' | 'bottom')[];
  tabBar?: boolean;
}) {
  const c = useColors();
  const tabInset = useTabBarInset();
  return (
    <SafeAreaView edges={edges ?? []} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={[styles.screen, tabBar && { paddingBottom: 48 + tabInset }]}
        scrollIndicatorInsets={tabBar ? { bottom: tabInset } : undefined}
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

/** Zdjęcie albo inicjały na kolorowym tle (każde imię ma zawsze ten sam kolor). */
export function Avatar({ name, uri, size = 48 }: { name: string; uri?: string | null; size?: number }) {
  const hue = useHue(hueOf(name));
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={box} accessibilityIgnoresInvertColors />;
  const initials = name
    .replace(/\./g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return (
    <View style={[box, { backgroundColor: hue.bg, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: hue.fg, fontWeight: '700', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

/** Nagłówek sekcji z linkiem po prawej (jak "See All" w Fiverr). */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: c.text }]}>{title}</Text>
      {action && onAction && (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="link">
          <Text style={[styles.sectionAction, { color: c.accentInk }]}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Zakładki tekstowe z kreską pod wybraną (jak w Booksy), przewijane w poziomie. */
export function UnderlineTabs<T extends string>({ items, value, onChange }: { items: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View style={[styles.tabsWrap, { borderColor: c.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {items.map((item) => {
          const on = item.value === value;
          return (
            <Pressable
              key={item.value}
              onPress={() => onChange(item.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.tab, { borderColor: on ? c.accent : 'transparent' }]}
            >
              <Text style={[styles.tabText, { color: on ? c.text : c.textMuted, fontWeight: on ? '600' : '500' }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export type PillTone = 'default' | 'secondary' | 'destructive' | 'outline' | 'accent';

/** Mała etykieta statusu (np. "Opłacona") w kolorze tonu. */
export function Pill({ label, tone = 'secondary' }: { label: string; tone?: PillTone }) {
  const c = useColors();
  const [bg, fg] =
    tone === 'default' || tone === 'accent'
      ? [c.accentSoft, c.accentInk]
      : tone === 'destructive'
        ? [c.destructiveSoft, c.destructive]
        : [c.muted, tone === 'outline' ? c.text : c.textMuted];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}
