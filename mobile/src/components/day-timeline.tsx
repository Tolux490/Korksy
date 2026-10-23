import type { DayPlan, DayPlanLesson } from '@korki/api-types';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, useColors } from '@/constants/theme';
import { hhmm } from '@/lib/dates';

const HOUR = 64;
const GUTTER = 46;

/** Oś godzin jak w kalendarzu w telefonie: dostępność, blokady, zajętości z kalendarza i lekcje. */
export function DayTimeline({ plan, onLessonPress }: { plan: DayPlan; onLessonPress: (lesson: DayPlanLesson) => void }) {
  const c = useColors();
  const { firstHour, lastHour } = plan;
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const top = (m: number) => ((m - firstHour * 60) / 60) * HOUR;
  const height = (s: number, e: number) => Math.max(((e - s) / 60) * HOUR, 20);

  return (
    <View style={[styles.wrap, { borderColor: c.border, backgroundColor: c.card }]}>
      <View style={{ height: hours.length * HOUR }}>
        {hours.map((h) => (
          <View key={h} style={[styles.hourRow, { top: top(h * 60), borderColor: c.border }]}>
            <Text style={[styles.hourLabel, { color: c.textMuted, backgroundColor: c.card }]}>{hhmm(h * 60)}</Text>
          </View>
        ))}

        <View style={styles.lane}>
          {plan.available.map(([s, e]) => (
            <View key={`a${s}`} style={[styles.block, { top: top(s), height: height(s, e), backgroundColor: c.available }]}>
              <Text style={[styles.tag, { color: c.availableText }]}>dostępny</Text>
            </View>
          ))}
          {plan.blocked.map(([s, e]) => (
            <View key={`b${s}`} style={[styles.block, { top: top(s), height: height(s, e), backgroundColor: c.destructiveSoft }]}>
              <Text style={[styles.tag, { color: c.destructive }]}>zablokowane</Text>
            </View>
          ))}
          {plan.busy.map(([s, e]) => (
            <View
              key={`c${s}`}
              style={[styles.block, styles.busy, { top: top(s), height: height(s, e), backgroundColor: c.muted, borderColor: c.textMuted }]}
            >
              <Text style={[styles.tag, { color: c.textMuted }]}>Twój kalendarz</Text>
            </View>
          ))}
          {plan.lessons.map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={`${l.start}–${l.end}, ${l.subject}, ${l.studentName}`}
              onPress={() => onLessonPress(l)}
              style={({ pressed }) => [
                styles.lesson,
                {
                  top: top(l.startMin),
                  height: height(l.startMin, l.endMin),
                  backgroundColor: l.solid ? c.primary : c.primarySoft,
                  borderColor: c.primary,
                  borderStyle: l.solid ? 'solid' : 'dashed',
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text numberOfLines={1} style={[styles.lessonTitle, { color: l.solid ? c.primaryText : c.text }]}>
                {l.start}–{l.end} · {l.studentName}
              </Text>
              <Text numberOfLines={1} style={[styles.lessonSub, { color: l.solid ? c.primaryText : c.text }]}>
                {l.subject} · {l.mode === 'online' ? 'online' : l.mode === 'at_tutor' ? 'u Ciebie' : (l.place ?? 'u ucznia')}
              </Text>
            </Pressable>
          ))}
          {plan.nowMinutes !== null && plan.nowMinutes >= firstHour * 60 && plan.nowMinutes <= lastHour * 60 && (
            <View pointerEvents="none" style={[styles.now, { top: top(plan.nowMinutes) - 5 }]}>
              <View style={[styles.nowDot, { backgroundColor: c.now }]} />
              <View style={[styles.nowLine, { backgroundColor: c.now }]} />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.lg, padding: 8 },
  hourRow: { position: 'absolute', left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth },
  hourLabel: { width: GUTTER - 6, marginTop: -8, fontSize: 11, textAlign: 'right', paddingRight: 6 },
  lane: { position: 'absolute', top: 0, bottom: 0, left: GUTTER, right: 0 },
  block: { position: 'absolute', left: 0, right: 0, borderRadius: Radius.sm, paddingHorizontal: 6, paddingTop: 2 },
  busy: { left: '50%', borderWidth: 1, borderStyle: 'dashed' },
  tag: { fontSize: 10 },
  lesson: { position: 'absolute', left: 4, right: 4, borderRadius: 10, borderLeftWidth: 4, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' },
  lessonTitle: { fontSize: 12, fontWeight: '600' },
  lessonSub: { fontSize: 12, opacity: 0.9 },
  now: { position: 'absolute', left: -5, right: 0, flexDirection: 'row', alignItems: 'center', zIndex: 10 },
  nowDot: { width: 10, height: 10, borderRadius: 5 },
  nowLine: { flex: 1, height: 2 },
});
