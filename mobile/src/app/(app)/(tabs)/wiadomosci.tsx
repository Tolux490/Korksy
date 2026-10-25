import type { ConversationItem } from '@korki/api-types';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, ErrorBox, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { useApi } from '@/lib/api';
import { isoToLocal, shortDateTime } from '@/lib/dates';
import { useSession } from '@/lib/session';

/** Lista rozmów (jak /wiadomosci na stronie): nieprzeczytane pogrubione. */
export default function MessagesScreen() {
  const c = useColors();
  const { user } = useSession();
  const { data, error, refreshing, reload } = useApi<ConversationItem[]>('/api/v1/conversations');

  return (
    <Screen edges={['top']} tabBar refreshing={refreshing} onRefresh={reload}>
      <AppText variant="title">Wiadomości</AppText>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.length === 0 && (
        <Card>
          <AppText variant="muted">
            {user?.role === 'tutor'
              ? 'Nie masz jeszcze wiadomości od uczniów.'
              : 'Wejdź na profil korepetytora w zakładce Szukaj i napisz wiadomość.'}
          </AppText>
        </Card>
      )}
      {data && data.length > 0 && (
        <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
          {data.map((conv, i) => {
            const at = conv.lastAt ? isoToLocal(conv.lastAt) : null;
            return (
              <Pressable
                key={conv.id}
                onPress={() => router.push({ pathname: '/rozmowa/[id]', params: { id: conv.id } })}
                style={({ pressed }) => [styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.avatar, { backgroundColor: c.muted }]}>
                  <AppText style={{ fontWeight: '700' }}>{conv.partnerName.charAt(0)}</AppText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.top}>
                    <AppText style={{ fontWeight: conv.unread ? '700' : '500', flex: 1 }} numberOfLines={1}>
                      {conv.partnerName}
                    </AppText>
                    {at && <AppText variant="muted">{shortDateTime(at.date, at.time)}</AppText>}
                  </View>
                  <AppText variant={conv.unread ? 'small' : 'muted'} numberOfLines={1} style={conv.unread ? { fontWeight: '600' } : undefined}>
                    {conv.lastMessage ?? 'Brak wiadomości'}
                  </AppText>
                </View>
                {conv.unread && <View style={[styles.dot, { backgroundColor: c.primary }]} />}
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
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
