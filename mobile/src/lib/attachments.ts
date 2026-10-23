import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { ApiError, apiPost } from './api';
import { supabase } from './supabase';

/** Te same zasady co na serwerze (src/lib/chat.ts): typy, 10 MB, najwyżej 3 pliki w wiadomości. */
export const MAX_FILES = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export interface LocalFile {
  uri: string;
  name: string;
  size: number | null;
  type: string;
}

export interface UploadedFile {
  path: string;
  name: string;
  size: number;
  type: string;
}

const typeOf = (name: string, mime?: string | null) => {
  if (mime && Object.values(TYPES).includes(mime)) return mime;
  return TYPES[name.split('.').pop()?.toLowerCase() ?? ''] ?? mime ?? 'application/octet-stream';
};

/** Zdjęcie z aparatu albo z galerii (JPEG w wysokiej jakości, mieści się w limicie 10 MB). */
export async function pickPhotos(source: 'camera' | 'library', limit: number): Promise<LocalFile[]> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new ApiError(0, 'permission', 'Zezwól aplikacji na dostęp do aparatu w Ustawieniach telefonu.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: limit > 1, selectionLimit: limit });
  if (result.canceled) return [];
  return result.assets.slice(0, limit).map((a, i) => {
    const name = a.fileName ?? `zdjecie-${Date.now()}-${i + 1}.jpg`;
    return { uri: a.uri, name, size: a.fileSize ?? null, type: typeOf(name, a.mimeType) };
  });
}

/** Plik z telefonu (PDF, DOCX, TXT, zdjęcie). */
export async function pickDocuments(limit: number): Promise<LocalFile[]> {
  const result = await DocumentPicker.getDocumentAsync({ type: Object.values(TYPES), multiple: limit > 1, copyToCacheDirectory: true });
  if (result.canceled) return [];
  return result.assets.slice(0, limit).map((a) => ({ uri: a.uri, name: a.name, size: a.size ?? null, type: typeOf(a.name, a.mimeType) }));
}

/** Wgranie przez jednorazowy podpisany link z serwera do prywatnego bucketu rozmowy. */
export async function uploadFile(conversationId: string, file: LocalFile): Promise<UploadedFile> {
  if (!Object.values(TYPES).includes(file.type)) throw new ApiError(0, 'type', 'Można wysłać zdjęcie, PDF, DOCX albo TXT.');
  const data = await (await fetch(file.uri)).arrayBuffer();
  const size = file.size ?? data.byteLength;
  if (size > MAX_BYTES) throw new ApiError(0, 'size', `Plik „${file.name}” ma ponad 10 MB.`);

  const ticket = await apiPost<{ path: string; token: string }>(`/api/v1/conversations/${conversationId}/attachments`, {
    name: file.name,
    size,
    type: file.type,
  });
  const { error } = await supabase.storage.from('chat-attachments').uploadToSignedUrl(ticket.path, ticket.token, data, { contentType: file.type });
  if (error) throw new ApiError(0, 'upload', 'Nie udało się wysłać pliku. Spróbuj ponownie.');
  return { path: ticket.path, name: file.name, size, type: file.type };
}
