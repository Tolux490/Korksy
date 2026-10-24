import type { ChatMessageItem, ConversationDetail } from '@korki/api-types';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ImageViewer, type ViewerImage } from '@/components/image-viewer';
import { AppText, Button, Chip, ErrorBox, Loading } from '@/components/ui';
import { Radius, Spacing, useColors } from '@/constants/theme';
import { apiGet, apiPost, errorMessage } from '@/lib/api';
import { type LocalFile, MAX_FILES, pickDocuments, pickPhotos, type UploadedFile, uploadFile } from '@/lib/attachments';
import { useSession } from '@/lib/session';
import { isoToLocal, shortDateTime } from '@/lib/dates';

const POLL_MS = 4000;
/** Treść wiadomości wysłanej bez tekstu (serwer: ATTACHMENT_ONLY_BODY) — wtedy pokazujemy same pliki. */
const ATTACHMENT_ONLY_BODY = 'Załącznik';

function merge(current: ChatMessageItem[], incoming: ChatMessageItem[]) {
  const fresh = incoming.filter((m) => !current.some((c) => c.id === m.id));
  return fresh.length ? [...current, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : current;
}

const fileSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Wątek czatu: wysyłka przez serwer (maskowanie kontaktów jak na stronie), nowe wiadomości co kilka sekund i pushem.
 * Zdjęcia (aparat, galeria) i pliki po pierwszej opłaconej lekcji: wgrywane do prywatnego bucketu, otwierane podpisanym linkiem.
 */
export default function ConversationScreen() {
  const c = useColors();
  const { user } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [conv, setConv] = useState<Omit<ConversationDetail, 'messages'> | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ViewerImage | null>(null);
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

  async function attach(pick: () => Promise<LocalFile[]>) {
    setMenuOpen(false);
    setNotice(null);
    try {
      const picked = await pick();
      if (!picked.length) return;
      setUploading(true);
      for (const file of picked) {
        const uploaded = await uploadFile(id, file);
        setFiles((current) => [...current, uploaded].slice(0, MAX_FILES));
      }
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  async function send() {
    const body = text.trim();
    if (!body && files.length === 0) return;
    setSending(true);
    try {
      const res = await apiPost<{ message: ChatMessageItem | null; notice: string | null }>(`/api/v1/conversations/${id}/messages`, {
        body,
        attachments: files,
      });
      setText('');
      setFiles([]);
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
  const room = MAX_FILES - files.length;

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          title: conv.partnerName,
          headerRight: conv.tutorSlug
            ? () => <Button size="sm" variant="ghost" title="Profil" onPress={() => router.push({ pathname: '/korepetytor/[slug]', params: { slug: conv.tutorSlug! } })} />
            : undefined,
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.list} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
          {!conv.contactUnlocked && (
            <View style={[styles.info, { backgroundColor: c.muted }]}>
              <AppText variant="muted">
                {user?.role === 'tutor'
                  ? 'Do pierwszej opłaconej lekcji z tym uczniem ukrywamy numery telefonów, e-maile i linki. Zdjęcia i pliki (np. notatki) odblokują się po niej, u Ciebie i u ucznia.'
                  : 'Do pierwszej opłaconej lekcji ukrywamy numery telefonów, e-maile i linki, a zdjęcia i pliki można wysyłać dopiero po niej. Płacąc w aplikacji, masz zwrot, gdy korepetytor odwoła lekcję.'}
              </AppText>
            </View>
          )}
          {messages.length === 0 && (
            <AppText variant="muted" style={{ textAlign: 'center' }}>
              Napisz pierwszą wiadomość.
            </AppText>
          )}
          {messages.map((m) => {
            const at = isoToLocal(m.createdAt);
            const onlyFiles = m.body === ATTACHMENT_ONLY_BODY && m.attachments.length > 0;
            return (
              <View key={m.id} style={[styles.bubbleWrap, m.mine ? styles.mine : styles.theirs]}>
                {m.attachments
                  .filter((a) => a.type.startsWith('image/') && a.url)
                  .map((a) => (
                    <Pressable key={a.url} onPress={() => setViewing({ url: a.url, name: a.name })} accessibilityLabel={`Zdjęcie ${a.name}, otwórz`}>
                      <Image source={{ uri: a.url }} style={[styles.photo, { backgroundColor: c.muted }]} contentFit="cover" />
                    </Pressable>
                  ))}
                {(!onlyFiles || m.attachments.some((a) => !a.type.startsWith('image/'))) && (
                  <View style={[styles.bubble, { backgroundColor: m.mine ? c.primary : c.muted }]}>
                    {!onlyFiles && <AppText style={{ color: m.mine ? c.primaryText : c.text }}>{m.body}</AppText>}
                    {m.attachments
                      .filter((a) => !a.type.startsWith('image/'))
                      .map((a) => (
                        <Pressable key={a.url || a.name} onPress={() => a.url && WebBrowser.openBrowserAsync(a.url)}>
                          <AppText style={{ color: m.mine ? c.primaryText : c.text, textDecorationLine: 'underline' }}>
                            Plik: {a.name} ({fileSize(a.size)})
                          </AppText>
                        </Pressable>
                      ))}
                  </View>
                )}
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

        {/* wybrane pliki przed wysłaniem */}
        {(files.length > 0 || uploading) && (
          <View style={styles.pending}>
            {files.map((f) => (
              <View key={f.path} style={[styles.pendingItem, { backgroundColor: c.muted }]}>
                <AppText variant="small" numberOfLines={1} style={{ flex: 1 }}>
                  {f.type.startsWith('image/') ? 'Zdjęcie' : 'Plik'}: {f.name}
                </AppText>
                <Pressable accessibilityLabel={`Usuń ${f.name}`} onPress={() => setFiles((cur) => cur.filter((x) => x.path !== f.path))}>
                  <AppText variant="small">✕</AppText>
                </Pressable>
              </View>
            ))}
            {uploading && (
              <View style={styles.pendingItem}>
                <ActivityIndicator />
                <AppText variant="muted">Wysyłanie pliku…</AppText>
              </View>
            )}
          </View>
        )}

        {menuOpen && (
          <View style={styles.menu}>
            <Chip label="Zrób zdjęcie" onPress={() => attach(() => pickPhotos('camera', 1))} />
            <Chip label="Zdjęcie z galerii" onPress={() => attach(() => pickPhotos('library', room))} />
            <Chip label="Plik (PDF, DOCX)" onPress={() => attach(() => pickDocuments(room))} />
          </View>
        )}

        <View style={[styles.composer, { borderColor: c.border }]}>
          {conv.contactUnlocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dodaj zdjęcie lub plik"
              disabled={uploading || room <= 0}
              onPress={() => setMenuOpen((open) => !open)}
              style={({ pressed }) => [styles.plus, { borderColor: c.border, opacity: uploading || room <= 0 ? 0.4 : pressed ? 0.7 : 1 }]}
            >
              <AppText variant="heading">{menuOpen ? '✕' : '+'}</AppText>
            </Pressable>
          )}
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={files.length ? 'Dodaj opis (opcjonalnie)…' : 'Napisz wiadomość…'}
            placeholderTextColor={c.textMuted}
            multiline
            maxLength={4000}
            style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.card }]}
          />
          <Button title="Wyślij" onPress={send} loading={sending} disabled={uploading || (!text.trim() && files.length === 0)} />
        </View>
      </KeyboardAvoidingView>
      <ImageViewer image={viewing} onClose={() => setViewing(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.lg, gap: Spacing.sm },
  info: { borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  bubbleWrap: { maxWidth: '85%', gap: 4 },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  photo: { width: 220, height: 220, borderRadius: 14 },
  pending: { paddingHorizontal: Spacing.md, gap: 6 },
  pendingItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: 8 },
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingTop: Spacing.sm },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm, padding: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  plus: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: 10, maxHeight: 120, fontSize: 16 },
});
