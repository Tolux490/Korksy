import type { InterestsData } from '@korki/api-types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { InterestGrid } from '@/components/interest-grid';
import { AppText, Button, ErrorBox, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { apiPut, errorMessage, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Twoje przedmioty: te same co przy rejestracji; aplikacja pokazuje je na początku ekranu głównego i wyszukiwarki. */
export default function InterestsScreen() {
  const { data, error, reload } = useApi<InterestsData>('/api/v1/me/interests');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading rows={3} />;
  return <InterestsForm data={data} />;
}

function InterestsForm({ data }: { data: InterestsData }) {
  const { user } = useSession();
  const [selected, setSelected] = useState(data.selected);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await apiPut('/api/v1/me/interests', { subjects: selected });
      router.back();
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <View style={{ gap: Spacing.xs }}>
        <AppText variant="title">{user?.role === 'parent' ? 'Z czego dziecko potrzebuje korepetycji?' : 'Z czego potrzebujesz korepetycji?'}</AppText>
        <AppText variant="muted">Te przedmioty pokażemy na początku ekranu głównego i wyszukiwarki. Możesz wybrać kilka.</AppText>
      </View>
      <InterestGrid subjects={data.subjects} selected={selected} onChange={setSelected} />
      <Button variant="accent" title={selected.length ? `Zapisz (${selected.length})` : 'Zapisz'} loading={saving} onPress={save} />
    </Screen>
  );
}
