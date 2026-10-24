import { router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { AppText } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';

export interface MenuItem {
  icon: IconName;
  title: string;
  /** druga linijka pod tytułem */
  description?: string;
  /** krótka wartość po prawej, np. wybrany motyw */
  value?: string;
  href?: Href;
  /** strona www (otwiera się w przeglądarce w aplikacji) */
  url?: string;
  onPress?: () => void;
  destructive?: boolean;
}

/** Sekcja menu jak w ustawieniach telefonu: nagłówek i lista wierszy z ikoną i strzałką. */
export function MenuSection({ title, items }: { title?: string; items: MenuItem[] }) {
  const c = useColors();
  if (!items.length) return null;
  return (
    <View style={{ gap: Spacing.sm }}>
      {title && (
        <AppText variant="heading" style={styles.title}>
          {title}
        </AppText>
      )}
      <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
        {items.map((item, i) => {
          const color = item.destructive ? c.destructive : c.text;
          const open = () => {
            if (item.onPress) item.onPress();
            else if (item.href) router.push(item.href);
            else if (item.url) void WebBrowser.openBrowserAsync(item.url);
          };
          return (
            <Pressable
              key={item.title}
              onPress={open}
              accessibilityRole={item.url ? 'link' : 'button'}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.muted }]}
            >
              <Icon name={item.icon} color={color} />
              <View style={[styles.body, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ color, fontWeight: '500' }}>{item.title}</AppText>
                  {item.description ? (
                    <AppText variant="muted" numberOfLines={1}>
                      {item.description}
                    </AppText>
                  ) : null}
                </View>
                {item.value ? <AppText variant="muted">{item.value}</AppText> : null}
                {!item.destructive && (
                  <Icon
                    name={item.url ? { ios: 'arrow.up.right', md: 'arrow_outward' } : { ios: 'chevron.right', md: 'chevron_right' }}
                    size={14}
                    color={c.textMuted}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: Spacing.xs, marginTop: Spacing.sm },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg, paddingLeft: Spacing.lg },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 56, paddingVertical: Spacing.md, paddingRight: Spacing.lg },
});
