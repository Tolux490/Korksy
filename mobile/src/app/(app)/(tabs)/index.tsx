import { AppText, Button, Centered } from '@/components/ui';
import { LessonsHome } from '@/components/lessons-home';
import { TutorToday } from '@/components/tutor-today';
import { API_URL } from '@/lib/api';
import { useSession } from '@/lib/session';
import * as WebBrowser from 'expo-web-browser';

export default function HomeScreen() {
  const { user } = useSession();
  if (user?.role === 'tutor') return <TutorToday />;
  if (user?.role === 'admin') {
    return (
      <Centered>
        <AppText variant="title">Panel admina</AppText>
        <AppText variant="muted" style={{ textAlign: 'center' }}>
          Panel admina działa w przeglądarce.
        </AppText>
        <Button title="Otwórz panel" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/admin`)} />
      </Centered>
    );
  }
  return <LessonsHome />;
}
