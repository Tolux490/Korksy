import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Field, Screen } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiGet, apiPost, errorMessage, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { BRAND_NAME } from '@/lib/brand';

/** Twoje dane (RODO): kopia danych i usunięcie konta (wymóg App Store i Google Play). */
export default function PrivacyScreen() {
  const { user, signOut } = useSession();
  const role = user?.role;
  return (
    <Screen>
      <DataCard canDelete={role === 'parent' || role === 'adult_student' || role === 'tutor'} onDeleted={signOut} />
    </Screen>
  );
}

/** Kopia danych (RODO) i usunięcie konta. */
function DataCard({ canDelete, onDeleted }: { canDelete: boolean; onDeleted: () => void }) {
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');
  const { data: deletion } = useApi<{ blockers: string[] }>(canDelete ? '/api/v1/me/deletion' : null);
  const c = useColors();

  async function exportData() {
    setExporting(true);
    try {
      const res = await apiGet<{ fileName: string; data: unknown }>('/api/v1/me/export');
      const file = new File(Paths.cache, res.fileName);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(res.data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: `Moje dane z ${BRAND_NAME}` });
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  function deleteAccount() {
    Alert.alert('Usunąć konto?', 'Od razu Cię wylogujemy. Po 30 dniach usuniemy dane osobowe. Tej operacji nie cofniesz samodzielnie.', [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń konto',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await apiPost('/api/v1/me/deletion', { confirm });
            Alert.alert('Konto usunięte', 'Jeśli to pomyłka, napisz do nas w ciągu 30 dni.');
            onDeleted();
          } catch (e) {
            Alert.alert('Nie udało się', errorMessage(e));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  }

  return (
    <Card>
      <AppText variant="heading">Twoje dane</AppText>
      <AppText variant="muted">Kopia wszystkiego, co o Tobie przechowujemy: profil, lekcje, płatności, wiadomości (plik JSON).</AppText>
      <Button variant="outline" title="Pobierz moje dane" loading={exporting} onPress={exportData} />
      {canDelete && (
        <View style={[styles.danger, { borderColor: c.destructive }]}>
          <AppText style={{ fontWeight: '600' }}>Usuń konto</AppText>
          {deletion && deletion.blockers.length > 0 ? (
            deletion.blockers.map((b) => (
              <AppText key={b} variant="muted">
                • {b}
              </AppText>
            ))
          ) : (
            <>
              <Field label="Wpisz USUŃ, żeby potwierdzić" value={confirm} onChangeText={setConfirm} />
              <Button variant="outline" title="Usuń konto" disabled={confirm.trim().toUpperCase() !== 'USUŃ'} loading={deleting} onPress={deleteAccount} />
            </>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  danger: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm, marginTop: Spacing.sm },
});
