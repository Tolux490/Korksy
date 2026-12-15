import type { VerificationData } from '@korki/api-types';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { AppText, Badge, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPost, errorMessage, useApi } from '@/lib/api';
import { permissionDenied } from '@/lib/permissions';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { BRAND_NAME } from '@/lib/brand';

const STATUS: Record<VerificationData['status'], { label: string; tone: 'default' | 'secondary' | 'destructive' | 'outline'; text: string }> = {
  none: { label: 'brak', tone: 'secondary', text: 'Wgraj dokument tożsamości albo zaświadczenie z Rejestru Sprawców Przestępstw na Tle Seksualnym.' },
  submitted: { label: 'sprawdzamy', tone: 'secondary', text: 'Dokument wysłany. Zwykle sprawdzamy go w 1–2 dni robocze.' },
  approved: { label: 'zweryfikowany', tone: 'default', text: 'Masz znaczek „zweryfikowany” na profilu.' },
  needs_changes: { label: 'do poprawy', tone: 'destructive', text: 'Prosimy o poprawiony dokument.' },
  rejected: { label: 'odrzucona', tone: 'destructive', text: 'Weryfikacja odrzucona. Możesz wgrać nowy dokument.' },
};

const MAX_BYTES = 10 * 1024 * 1024;

/** Weryfikacja korepetytora: dokument do prywatnego schowka (tylko nasz zespół go widzi) i zgłoszenie. */
export default function VerificationScreen() {
  const { user } = useSession();
  const { data, error, refreshing, reload } = useApi<VerificationData>('/api/v1/tutor/verification');
  const [busy, setBusy] = useState(false);
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data || !user) return <Loading />;
  const status = STATUS[data.status];

  async function upload(file: { uri: string; name: string; type: string }) {
    setBusy(true);
    try {
      const body = await (await fetch(file.uri)).arrayBuffer();
      if (body.byteLength > MAX_BYTES) throw new Error('Plik może mieć najwyżej 10 MB.');
      const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
      const path = `${user!.id}/${Date.now()}.${ext}`;
      // polityka bucketu: korepetytor wgrywa tylko do własnego folderu, czyta tylko serwer
      const { error: uploadError } = await supabase.storage.from('verification-docs').upload(path, body, { contentType: file.type });
      if (uploadError) throw new Error('Nie udało się wgrać pliku. Dozwolone: PDF, JPG, PNG.');
      const res = await apiPost<{ message: string }>('/api/v1/tutor/verification', { path });
      Alert.alert('Wysłane', res.message);
      reload();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function fromCamera() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return permissionDenied('aparat');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!result.canceled) await upload({ uri: result.assets[0].uri, name: 'dokument.jpg', type: 'image/jpeg' });
  }

  async function fromFiles() {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true });
    if (!result.canceled) {
      const a = result.assets[0];
      await upload({ uri: a.uri, name: a.name, type: a.mimeType ?? 'application/pdf' });
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <AppText variant="heading" style={{ flex: 1 }}>
            Weryfikacja
          </AppText>
          <Badge label={status.label} tone={status.tone} />
        </View>
        <AppText variant="small">{status.text}</AppText>
        {data.reviewNote && <AppText variant="muted">Uwagi: {data.reviewNote}</AppText>}
      </Card>
      {data.status !== 'approved' && data.status !== 'submitted' && (
        <Card>
          <AppText variant="muted">Dokument trafia do prywatnego schowka. Zobaczy go tylko osoba z zespołu {BRAND_NAME}, która go sprawdza.</AppText>
          <Button title="Zrób zdjęcie dokumentu" loading={busy} onPress={fromCamera} />
          <Button variant="outline" title="Wybierz plik (PDF, JPG, PNG)" disabled={busy} onPress={fromFiles} />
        </Card>
      )}
    </Screen>
  );
}
