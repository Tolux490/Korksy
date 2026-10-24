import type { NotificationItem, NotificationsData } from '@korki/api-types';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { AppText, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiPost, useApi } from '@/lib/api';
import { useBadges } from '@/lib/badges';
import { isoToLocal, shortDateTime } from '@/lib/dates';

const ICONS: Record<string, IconName> = {
  new_message: { ios: 'bubble.left', md: 'chat' },
  booking_confirmed: { ios: 'calendar.badge.checkmark', md: 'event_available' },
  booking_confirmed_tutor: { ios: 'calendar.badge.checkmark', md: 'event_available' },
  lesson_cancelled: { ios: 'calendar.badge.minus', md: 'event_busy' },
  lesson_rescheduled: { ios: 'calendar.badge.clock', md: 'schedule' },
  lesson_late_cancelled: { ios: 'calendar.badge.exclamationmark', md: 'event_busy' },
  lesson_reminder: { ios: 'alarm', md: 'alarm' },
  mark_lesson: { ios: 'checkmark.circle', md: 'task_alt' },
  lesson_note: { ios: 'note.text', md: 'description' },
  review_request: { ios: 'star', md: 'star' },
  payout_sent: { ios: 'banknote', md: 'payments' },
  package_ending: { ios: 'shippingbox', md: 'inventory_2' },
  series_payment_due: { ios: 'creditcard', md: 'credit_card' },
  verification_decision: { ios: 'checkmark.shield', md: 'verified_user' },
};
const DEFAULT_ICON: IconName = { ios: 'bell', md: 'notifications' };

/** Dzwonek: ostatnie powiadomienia (te same co e-maile i pushe); otwarcie ekranu oznacza wszystkie jako przeczytane. */
export default function NotificationsScreen() {
  const c = useColors();
  const { data, error, refreshing, reload } = useApi<NotificationsData>('/api/v1/notifications');
  const { refresh: refreshBadges } = useBadges();

  useFocusEffect(
    useCallback(() => {
      // kropki „nowe” zostają na ekranie do następnego wejścia
      void apiPost('/api/v1/notifications', {})
        .then(refreshBadges)
        .catch(() => {});
    }, [refreshBadges]),
  );

  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  const open = (n: NotificationItem) => n.path && router.push(n.path as never);

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button size="sm" variant="ghost" title="Ustawienia" onPress={() => router.push('/ustawienia-powiadomien')} />
          ),
        }}
      />
      {data.items.length === 0 && (
        <Card>
          <AppText variant="heading">Brak powiadomień</AppText>
          <AppText variant="muted">Tu zobaczysz rezerwacje, przypomnienia o lekcjach, wiadomości i wypłaty.</AppText>
        </Card>
      )}
      {data.items.length > 0 && (
        <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
          {data.items.map((n, i) => {
            const at = isoToLocal(n.createdAt);
            return (
              <Pressable
                key={n.id}
                onPress={() => open(n)}
                disabled={!n.path}
                style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { backgroundColor: c.muted }]}
              >
                <View style={[styles.icon, { backgroundColor: c.muted }]}>
                  <Icon name={ICONS[n.type] ?? DEFAULT_ICON} size={18} color={c.text} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ fontWeight: n.read ? '400' : '600' }}>{n.title}</AppText>
                  <AppText variant="muted">{shortDateTime(at.date, at.time)}</AppText>
                </View>
                {!n.read && <View style={[styles.dot, { backgroundColor: c.destructive }]} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
