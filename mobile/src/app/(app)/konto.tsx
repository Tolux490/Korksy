import * as WebBrowser from 'expo-web-browser';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Card } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { API_URL } from '@/lib/api';
import { useSession } from '@/lib/session';

const ROLE_LABELS: Record<string, string> = {
  parent: 'Rodzic',
  adult_student: 'Uczeń (18+)',
  student_minor: 'Uczeń',
  tutor: 'Korepetytor',
  admin: 'Administrator',
};

export default function AccountScreen() {
  const c = useColors();
  const { user, signOut } = useSession();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title">Konto</AppText>
        <Card>
          <View style={{ gap: 2 }}>
            <AppText variant="heading">{user?.fullName}</AppText>
            <AppText variant="muted">{user?.email}</AppText>
          </View>
          <AppText variant="small">{user ? ROLE_LABELS[user.role] : ''}</AppText>
        </Card>
        <Button variant="outline" title="Ustawienia konta na stronie" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/konto`)} />
        <Button variant="ghost" title="Wyloguj" onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, gap: Spacing.lg },
});
