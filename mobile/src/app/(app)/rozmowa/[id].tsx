import type { ChatMessageItem, ConversationDetail } from '@korki/api-types';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, ErrorBox, Loading } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiGet, apiPost, errorMessage } from '@/lib/api';
import { isoToLocal, shortDateTime } from '@/lib/dates';

const POLL_MS = 4000;

function merge(current: ChatMessageItem[], incoming: ChatMessageItem[]) {
  const fresh = incoming.filter((m) => !current.some((c) => c.id === m.id));
  return fresh.length ? [...current, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : current;
}

/** Wątek czatu: wysyłka przez serwer (maskowanie kontaktów jak na stronie), nowe wiadomości co kilka sekund i pushem. */
export default function ConversationScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [conv, setConv] = useState<Omit<ConversationDetail, 'messages'> | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const latest = useRef<string | null>(null);

  const fetchMessages = useCallback(async () => {
    try {
      const after = latest.current ? `?after=${encodeURIComponent(latest.current)}` : '';
      const res = await apiGet<ConversationDetail>(`/api/v1/conversations/${id}${after}`);
      const { messages: incoming, ...meta } = res;
      setConv(meta);
      setError(null);
      if (incoming.length) {
        latest.current = incoming[incoming.length - 1].createdAt;
        setMessages((current) => merge(current, incoming));
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);

  // na ekranie: od razu i co kilka sekund; po wyjściu odpytywanie się zatrzymuje
  useFocusEffect(
    useCallback(() => {
      void fetchMessages();
      const timer = setInterval(() => void fetchMessages(), POLL_MS);
      return () => clearInterval(timer);
    }, [fetchMessages]),
  );

  async function send() {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const res = await apiPost<{ message: ChatMessageItem | null; notice: string | null }>(`/api/v1/conversations/${id}/messages`, { body });
      setText('');
      setNotice(res.notice);
      if (res.message) {
        latest.current = res.message.createdAt;
        setMessages((current) => merge(current, [res.message!]));
      }
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  if (!conv && error) return <ErrorBox message={error} onRetry={fetchMessages} />;
  if (!conv) return <Loading />;

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          title: conv.partnerName,
          headerRight: conv.tutorSlug ? () => <Button size="sm" variant="ghost" title="Profil" onPress={() => router.push({ pathname: '/korepetytor/[slug]', params: { slug: conv.tutorSlug! } })} /> : undefined,
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          {!conv.contactUnlocked && (
            <View style={[styles.info, { backgroundColor: c.muted }]}>
              <AppText variant="muted">
                Do pierwszej opłaconej lekcji ukrywamy numery telefonów, e-maile i linki. Płacąc w aplikacji, masz zwrot, gdy korepetytor odwoła lekcję.
              </AppText>
            </View>
          )}
          {messages.length === 0 && <AppText variant="muted" style={{ textAlign: 'center' }}>Napisz pierwszą wiadomość.</AppText>}
          {messages.map((m) => {
            const at = isoToLocal(m.createdAt);
            return (
              <View key={m.id} style={[styles.bubbleWrap, m.mine ? styles.mine : styles.theirs]}>
                <View style={[styles.bubble, { backgroundColor: m.mine ? c.primary : c.muted }]}>
                  <AppText style={{ color: m.mine ? c.primaryText : c.text }}>{m.body}</AppText>
                  {m.attachments.map((a) => (
                    <Pressable key={a.url} onPress={() => a.url && Linking.openURL(a.url)}>
                      <AppText style={{ color: m.mine ? c.primaryText : c.text, textDecorationLine: 'underline' }}>Plik: {a.name}</AppText>
                    </Pressable>
                  ))}
                </View>
                <AppText variant="muted" style={{ fontSize: 11 }}>
                  {shortDateTime(at.date, at.time)}
                </AppText>
              </View>
            );
          })}
        </ScrollView>

        {notice && (
          <AppText variant="muted" style={{ paddingHorizontal: Spacing.lg }}>
            {notice}
          </AppText>
        )}
        <View style={[styles.composer, { borderColor: c.border }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Napisz wiadomość…"
            placeholderTextColor={c.textMuted}
            multiline
            maxLength={4000}
            style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.card }]}
          />
          <Button title="Wyślij" onPress={send} loading={sending} disabled={!text.trim()} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.lg, gap: Spacing.sm },
  info: { borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  bubbleWrap: { maxWidth: '85%', gap: 2 },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm, padding: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: 10, maxHeight: 120, fontSize: 16 },
});
