import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { permissionDenied } from '@/lib/permissions';

export interface ViewerImage {
  url: string;
  name: string;
}

/**
 * Zdjęcie z czatu na pełnym ekranie: oryginalna jakość, przybliżanie palcami (iOS), zapis do aplikacji Zdjęcia.
 * Podpisany link jest ważny 10 minut; plik pobieramy do pamięci podręcznej i dopiero z niej zapisujemy w galerii.
 */
export function ImageViewer({ image, onClose }: { image: ViewerImage | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!image) return;
    setSaving(true);
    try {
      const permission = await requestPermissionsAsync(true, ['photo']);
      if (!permission.granted) {
        permissionDenied('dodawanie zdjęć do aplikacji Zdjęcia');
        return;
      }
      const folder = new Directory(Paths.cache, `zdjecia-${Date.now()}`);
      folder.create();
      const file = await File.downloadFileAsync(image.url, folder);
      await Asset.create(file.uri);
      file.delete();
      Alert.alert('Zapisano', 'Zdjęcie jest w aplikacji Zdjęcia.');
    } catch {
      Alert.alert('Nie udało się', 'Nie udało się zapisać zdjęcia. Spróbuj ponownie.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={!!image} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        {image && (
          // ScrollView z przybliżaniem: na iOS szczypanie i podwójne stuknięcie działają natywnie
          <ScrollView
            style={StyleSheet.absoluteFill}
            contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}
            maximumZoomScale={5}
            minimumZoomScale={1}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Image source={{ uri: image.url }} style={{ width, height }} contentFit="contain" transition={150} accessibilityLabel={image.name} />
          </ScrollView>
        )}

        <SafeAreaView edges={['top']} style={styles.top} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel="Zamknij" onPress={onClose} style={styles.round}>
            <Text style={styles.icon}>✕</Text>
          </Pressable>
        </SafeAreaView>

        <SafeAreaView edges={['bottom']} style={styles.bottom} pointerEvents="box-none">
          <Pressable accessibilityRole="button" onPress={save} disabled={saving} style={({ pressed }) => [styles.save, { opacity: pressed || saving ? 0.7 : 1 }]}>
            {saving ? <ActivityIndicator color="#18181B" /> : null}
            <Text style={styles.saveText}>{saving ? 'Zapisywanie…' : 'Zapisz w Zdjęciach'}</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'flex-end', padding: 12 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', padding: 16 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', margin: 4 },
  icon: { color: '#fff', fontSize: 18, fontWeight: '600' },
  save: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#FAFAFA', borderRadius: 999, paddingHorizontal: 22, paddingVertical: 12, marginBottom: 8 },
  saveText: { color: '#18181B', fontSize: 16, fontWeight: '600' },
});
