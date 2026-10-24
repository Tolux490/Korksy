import type { TutorCard } from '@korki/api-types';
import { router } from 'expo-router';

import { TutorListCard } from '@/components/tutor-card';
import { AppText, Button, Card, ErrorBox, Loading, Screen } from '@/components/ui';
import { useApi } from '@/lib/api';

/** Ulubieni korepetytorzy (serduszko w wyszukiwarce i na profilu). */
export default function FavoritesScreen() {
  const { data, error, refreshing, reload, setData } = useApi<{ tutors: TutorCard[] }>('/api/v1/favorites');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {data.tutors.length === 0 && (
        <Card>
          <AppText variant="heading">Nikogo tu jeszcze nie ma</AppText>
          <AppText variant="muted">Stuknij serduszko przy korepetytorze w wyszukiwarce albo na jego profilu, żeby zapisać go na później.</AppText>
          <Button title="Szukaj korepetytora" onPress={() => router.navigate('/szukaj')} />
        </Card>
      )}
      {data.tutors.map((t) => (
        <TutorListCard
          key={t.slug}
          tutor={t}
          showHeart
          // odznaczone serduszko: karta znika z listy od razu
          onSavedChange={(saved) => !saved && setData({ tutors: data.tutors.filter((x) => x.slug !== t.slug) })}
        />
      ))}
    </Screen>
  );
}
