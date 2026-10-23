import type { PaymentsData } from '@korki/api-types';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { isoToLocal, pln, shortDateTime } from '@/lib/dates';

/** Płatności i saldo (jak /panel/platnosci): historia, zwroty, wypłata salda na kartę. */
export default function PaymentsScreen() {
  const c = useColors();
  const { data, error, refreshing, reload } = useApi<PaymentsData>('/api/v1/payments');
  const [busy, setBusy] = useState(false);

  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  const cashout = () =>
    Alert.alert('Wypłacić saldo?', `${pln(data.cashoutAvailable)} wróci na kartę albo konto, z którego płaciłeś.`, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Wypłać',
        onPress: async () => {
          setBusy(true);
          try {
            const res = await apiPost<{ message: string }>('/api/v1/payments/cashout');
            Alert.alert('Zlecone', res.message);
            reload();
          } catch (e) {
            Alert.alert('Nie udało się', errorMessage(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Card>
        <AppText variant="muted">Saldo w aplikacji</AppText>
        <AppText variant="title">{pln(data.balance)}</AppText>
        <AppText variant="muted">Zwroty za odwołane lekcje trafiają tu od razu. Zapłacisz nim za kolejną lekcję albo wypłacisz na kartę.</AppText>
        {data.cashoutAvailable > 0 && <Button variant="outline" title={`Wypłać ${pln(data.cashoutAvailable)} na kartę`} loading={busy} onPress={cashout} />}
      </Card>

      {data.entries.length > 0 && (
        <Card>
          <AppText variant="heading">Ruchy na saldzie</AppText>
          {data.entries.map((e) => {
            const at = isoToLocal(e.date);
            return (
              <View key={e.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <AppText variant="small">{e.label}</AppText>
                  <AppText variant="muted">{shortDateTime(at.date, at.time)}</AppText>
                </View>
                <AppText style={{ fontWeight: '600', color: e.amount < 0 ? c.text : c.availableText }}>
                  {e.amount > 0 ? '+' : ''}
                  {pln(e.amount)}
                </AppText>
              </View>
            );
          })}
        </Card>
      )}

      <Card>
        <AppText variant="heading">Historia płatności</AppText>
        {data.payments.length === 0 && <AppText variant="muted">Nie masz jeszcze płatności.</AppText>}
        {data.payments.map((p) => {
          const at = isoToLocal(p.date);
          return (
            <View key={p.id} style={[styles.payment, { borderColor: c.border }]}>
              <View style={styles.row}>
                <AppText style={{ flex: 1, fontWeight: '600' }}>{pln(p.amount)}</AppText>
                <AppText variant="muted">{p.status}</AppText>
              </View>
              <AppText variant="small">{p.description}</AppText>
              <AppText variant="muted">
                {shortDateTime(at.date, at.time)} · {p.ref}
                {p.refunded > 0 ? ` · zwrot ${pln(p.refunded)}` : ''}
              </AppText>
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  payment: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.sm, gap: 2 },
});
