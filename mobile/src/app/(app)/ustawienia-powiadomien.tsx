import type { NotificationSettingsData } from '@korki/api-types';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { AppText, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { apiPut, errorMessage, useApi } from '@/lib/api';

type Category = NotificationSettingsData['categories'][number];

/** Co ma przychodzić w telefonie (push) i e-mailem, według kategorii; zapis od razu po przełączeniu. */
export default function NotificationSettingsScreen() {
  const c = useColors();
  const { data, error, reload, setData } = useApi<NotificationSettingsData>('/api/v1/me/notifications');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  async function change(category: Category, channel: 'push' | 'email', value: boolean) {
    const before = data!;
    const next = { categories: before.categories.map((x) => (x.id === category.id ? { ...x, [channel]: value } : x)) };
    setData(next);
    try {
      await apiPut('/api/v1/me/notifications', {
        prefs: Object.fromEntries(next.categories.map((x) => [x.id, { push: x.push, email: x.email }])),
      });
    } catch (e) {
      setData(before);
      Alert.alert('Nie udało się', errorMessage(e));
    }
  }

  return (
    <Screen>
      <AppText variant="muted">
        Powiadomienia w telefonie możesz też wyłączyć całkiem w ustawieniach telefonu. E-maili o rezerwacjach i płatnościach nie da się wyłączyć: to potwierdzenia.
      </AppText>
      {data.categories.map((cat) => (
        <Card key={cat.id}>
          <View style={{ gap: 2 }}>
            <AppText variant="heading">{cat.title}</AppText>
            <AppText variant="muted">{cat.description}</AppText>
          </View>
          <View style={[styles.line, { borderColor: c.border }]}>
            <AppText style={{ flex: 1 }}>W telefonie</AppText>
            <Switch value={cat.push} onValueChange={(v) => change(cat, 'push', v)} accessibilityLabel={`${cat.title}: w telefonie`} />
          </View>
          <View style={[styles.line, { borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <AppText>E-mail</AppText>
              {cat.lockedEmail && <AppText variant="muted">Zawsze włączony</AppText>}
            </View>
            <Switch
              value={cat.email}
              disabled={cat.lockedEmail}
              onValueChange={(v) => change(cat, 'email', v)}
              accessibilityLabel={`${cat.title}: e-mail`}
            />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.sm },
});
