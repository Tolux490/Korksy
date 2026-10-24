import type { EarningsData } from '@korki/api-types';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { API_URL, useApi } from '@/lib/api';
import { isoToLocal, longDate, pln, shortDateTime } from '@/lib/dates';

/** Zarobki korepetytora (jak /tutor/finanse): ten miesiąc, do wypłaty, wstrzymane, limit działalności nierejestrowanej. */
export default function EarningsScreen() {
  const c = useColors();
  const { data, error, refreshing, reload } = useApi<EarningsData>('/api/v1/tutor/earnings');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;
  const quarterPct = data.quarterLimit > 0 ? Math.round((data.quarterRevenue / data.quarterLimit) * 100) : 0;

  const tiles = [
    { label: 'Ten miesiąc', value: data.monthNet },
    { label: 'Do wypłaty (po 48 h)', value: data.available },
    { label: 'Zaplanowane lekcje', value: data.waiting },
    { label: 'Wypłacone łącznie', value: data.paidOut },
  ];

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {data.intro && (
        <Card style={{ borderColor: c.primary }}>
          <AppText variant="heading">Okres startowy: bez prowizji</AppText>
          <AppText variant="small">
            Do {longDate(isoToLocal(data.intro.endsAt).date).split(', ').pop()} płacisz tylko koszt płatności ({String(data.intro.rateBps / 100).replace('.', ',')}% +{' '}
            {pln(data.intro.fixedGrosze)} od lekcji). Dotyczy lekcji zarezerwowanych w tym czasie.
          </AppText>
        </Card>
      )}
      <View style={styles.grid}>
        {tiles.map((t) => (
          <View key={t.label} style={[styles.tile, { borderColor: c.border, backgroundColor: c.card }]}>
            <AppText variant="muted">{t.label}</AppText>
            <AppText variant="heading">{pln(t.value)}</AppText>
          </View>
        ))}
      </View>
      {data.held > 0 && <AppText variant="small">Wstrzymane do decyzji w sporze: {pln(data.held)}</AppText>}

      {data.quarterLimit > 0 && (
        <Card>
          <AppText variant="heading">Limit działalności nierejestrowanej</AppText>
          <AppText variant="small">
            W tym kwartale: {pln(data.quarterRevenue)} z {pln(data.quarterLimit)} ({quarterPct}%)
          </AppText>
          <View style={[styles.bar, { backgroundColor: c.muted }]}>
            <View style={[styles.fill, { width: `${Math.min(quarterPct, 100)}%`, backgroundColor: quarterPct >= 80 ? c.destructive : c.primary }]} />
          </View>
        </Card>
      )}

      <Card>
        <AppText variant="heading">Ostatnie lekcje</AppText>
        {data.rows.length === 0 && <AppText variant="muted">Jeszcze nie ma rozliczonych lekcji.</AppText>}
        {data.rows.map((r) => (
          <View key={r.id} style={[styles.row, { borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <AppText variant="small">
                {shortDateTime(r.date, r.start)} · {r.student}
              </AppText>
              <AppText variant="muted">
                {r.subject} · {r.status}
                {r.payoutAt ? ' · wypłacone' : ''}
              </AppText>
            </View>
            <AppText style={{ fontWeight: '600' }}>{pln(r.tutorNet)}</AppText>
          </View>
        ))}
      </Card>
      <Button variant="ghost" title="Eksport CSV na stronie" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/tutor/finanse`)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  tile: { flexBasis: '48%', flexGrow: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: Spacing.md, gap: 4 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.sm },
});
