import type { LessonListItem, LessonMode } from '@korki/api-types';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { AppText, Avatar, Button, Pill } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { dayOfMonth, monthName, weekdayShort } from '@/lib/dates';

const MODES: Record<LessonMode, { label: string; icon: IconName }> = {
  online: { label: 'Online', icon: { ios: 'video', md: 'videocam' } },
  at_tutor: { label: 'U korepetytora', icon: { ios: 'house', md: 'home' } },
  at_student: { label: 'U ucznia', icon: { ios: 'figure.walk', md: 'directions_walk' } },
};

/**
 * Karta lekcji jak wizyta w Booksy: status, przedmiot, z kim, forma; po prawej data w ramce (miesiąc, duży dzień, godzina).
 * Przy przeszłej lekcji "Zarezerwuj ponownie" prowadzi do rezerwacji u tego samego korepetytora.
 */
export function AppointmentCard({
  lesson: l,
  highlight,
  showStudent,
  rebook,
}: {
  lesson: LessonListItem;
  /** najbliższa lekcja: zielona ramka i etykieta */
  highlight?: boolean;
  showStudent?: boolean;
  rebook?: boolean;
}) {
  const c = useColors();
  const mode = MODES[l.mode];
  const slug = l.tutorSlug;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/lekcja/[id]', params: { id: l.id } })}
      accessibilityLabel={`${l.subject}, ${l.partnerName}, ${l.date} ${l.start}, ${l.statusLabel}`}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: c.card, borderColor: highlight ? c.accent : c.border, borderWidth: highlight ? 1.5 : StyleSheet.hairlineWidth },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.body}>
        <View style={styles.pills}>
          {highlight && <Pill label="Najbliższa" tone="accent" />}
          <Pill label={l.statusLabel} tone={l.statusTone} />
        </View>
        <Text style={[styles.subject, { color: c.text }]} numberOfLines={1}>
          {l.subject}
        </Text>
        <View style={styles.who}>
          <Avatar name={l.partnerName} uri={l.partnerPhotoUrl} size={26} />
          <AppText numberOfLines={1} style={{ flexShrink: 1, fontWeight: '500' }}>
            {l.partnerName}
            {showStudent ? <AppText variant="muted">{`  ·  dla: ${l.studentName}`}</AppText> : null}
          </AppText>
        </View>
        <View style={styles.who}>
          <Icon name={mode.icon} size={14} color={c.textMuted} />
          <AppText variant="muted">{mode.label}</AppText>
        </View>
        {rebook && slug && (
          <View style={{ marginTop: Spacing.sm, alignSelf: 'flex-start' }}>
            <Button size="sm" variant="accent" title="Zarezerwuj ponownie" onPress={() => router.push({ pathname: '/rezerwuj/[slug]', params: { slug } })} />
          </View>
        )}
      </View>
      <View style={[styles.date, { borderColor: c.border }]}>
        <Text style={[styles.month, { color: c.textMuted }]} numberOfLines={1} adjustsFontSizeToFit>
          {monthName(l.date)}
        </Text>
        <Text style={[styles.day, { color: c.text }]}>{dayOfMonth(l.date)}</Text>
        <Text style={[styles.time, { color: c.text }]}>
          {weekdayShort(l.date)} {l.start}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderRadius: Radius.xl, padding: Spacing.lg, gap: Spacing.md },
  body: { flex: 1, gap: 6 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  subject: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2, marginTop: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  date: { width: 92, borderLeftWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', paddingLeft: Spacing.md, gap: 2 },
  month: { fontSize: 13, fontWeight: '500' },
  day: { fontSize: 34, fontWeight: '700', letterSpacing: -1, lineHeight: 38 },
  time: { fontSize: 14, fontWeight: '600' },
});
