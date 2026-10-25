import type { TutorProfileData } from '@korki/api-types';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Badge, Button, Card, Chip, ErrorBox, Field, Loading, Screen } from '@/components/ui';
import { Spacing, useColors } from '@/constants/theme';
import { API_URL, apiPost, apiPut, errorMessage, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import * as WebBrowser from 'expo-web-browser';

async function send(run: () => Promise<{ message: string }>, onDone: () => void) {
  try {
    const res = await run();
    Alert.alert('Gotowe', res.message);
    onDone();
  } catch (e) {
    Alert.alert('Nie udało się', errorMessage(e));
  }
}

/** Profil korepetytora: publikacja, zdjęcie, opis, lokalizacja (przedmioty i ceny: /cennik). */
export default function TutorProfileScreen() {
  const { data, error, refreshing, reload } = useApi<TutorProfileData>('/api/v1/tutor/profile');
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <StatusCard profile={data} onChange={reload} />
      <PhotoCard photoUrl={data.photoUrl} onChange={reload} />
      <AboutCard profile={data} onChange={reload} />
      <LocationCard profile={data} onChange={reload} />
      <OnlineCard profile={data} onChange={reload} />
    </Screen>
  );
}

function StatusCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const active = profile.status === 'active';
  return (
    <Card>
      <View style={styles.line}>
        <AppText variant="heading" style={{ flex: 1 }}>
          Profil publiczny
        </AppText>
        <Badge label={active ? (profile.vacationMode ? 'ukryty (wakacje)' : 'widoczny') : 'szkic'} tone={active && !profile.vacationMode ? 'default' : 'secondary'} />
      </View>
      {!active && profile.progress.missing.length > 0 && (
        <View style={{ gap: 4 }}>
          <AppText variant="muted">Do publikacji brakuje:</AppText>
          {profile.progress.missing.map((m) => (
            <AppText key={m} variant="small">
              • {m}
            </AppText>
          ))}
        </View>
      )}
      {!active && (
        <Button
          title="Opublikuj profil"
          disabled={!profile.progress.canPublish}
          onPress={() =>
            Alert.alert('Opublikować profil?', 'Akceptujesz regulamin dla korepetytorów i zasady płatności w aplikacji.', [
              { text: 'Regulamin', onPress: () => WebBrowser.openBrowserAsync(`${API_URL}/regulamin`) },
              { text: 'Anuluj', style: 'cancel' },
              { text: 'Akceptuję, publikuj', onPress: () => send(() => apiPut('/api/v1/tutor/profile', { section: 'publish', terms: true }), onChange) },
            ])
          }
        />
      )}
      {active && (
        <Button size="sm" variant="outline" title="Zobacz, jak widzą Cię rodzice" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/korepetytor/${profile.slug}`)} />
      )}
    </Card>
  );
}

function PhotoCard({ photoUrl, onChange }: { photoUrl: string | null; onChange: () => void }) {
  const c = useColors();
  const { user } = useSession();
  const [busy, setBusy] = useState(false);

  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (result.canceled || !user) return;
    setBusy(true);
    try {
      const asset = result.assets[0];
      const path = `${user.id}/${Date.now()}.jpg`;
      const data = await (await fetch(asset.uri)).arrayBuffer();
      if (data.byteLength > 2 * 1024 * 1024) throw new Error('Zdjęcie może mieć najwyżej 2 MB.');
      // polityka bucketu: wgrywanie tylko do własnego folderu
      const { error } = await supabase.storage.from('tutor-photos').upload(path, data, { contentType: 'image/jpeg' });
      if (error) throw new Error('Nie udało się wgrać zdjęcia.');
      await send(() => apiPost('/api/v1/tutor/photo', { path }), onChange);
    } catch (e) {
      Alert.alert('Nie udało się', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <AppText variant="heading">Zdjęcie</AppText>
      <View style={styles.line}>
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.photo} />
        ) : (
          <View style={[styles.photo, { backgroundColor: c.muted, alignItems: 'center', justifyContent: 'center' }]}>
            <AppText variant="muted">brak</AppText>
          </View>
        )}
        <View style={{ flex: 1, gap: Spacing.sm }}>
          <AppText variant="muted">Wyraźna twarz, dobre światło. Profile ze zdjęciem rodzice wybierają częściej.</AppText>
          <Button size="sm" title={photoUrl ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'} loading={busy} onPress={pick} />
        </View>
      </View>
    </Card>
  );
}

function AboutCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const [bio, setBio] = useState(profile.bio);
  const [education, setEducation] = useState(profile.education);
  const [experience, setExperience] = useState(profile.experience);
  const [videoUrl, setVideoUrl] = useState(profile.videoUrl);
  return (
    <Card>
      <AppText variant="heading">O mnie</AppText>
      <Field label={`Opis (min. 150 znaków, teraz ${bio.trim().length})`} value={bio} onChangeText={setBio} multiline placeholder="Jak uczysz, z czym pomagasz, czego uczeń może się spodziewać" />
      <Field label="Wykształcenie" value={education} onChangeText={setEducation} multiline />
      <Field label="Doświadczenie" value={experience} onChangeText={setExperience} multiline />
      <Field label="Film na YouTube (opcjonalnie)" value={videoUrl} onChangeText={setVideoUrl} placeholder="https://youtu.be/…" />
      <AppText variant="muted">Bez telefonu, e-maila i linków. Kontakt odblokowuje się po pierwszej opłaconej lekcji.</AppText>
      <Button title="Zapisz opis" onPress={() => send(() => apiPut('/api/v1/tutor/profile', { section: 'about', bio, education, experience, videoUrl }), onChange)} />
    </Card>
  );
}

function LocationCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const [address, setAddress] = useState(profile.address);
  const [radius, setRadius] = useState(profile.travelRadiusKm);
  return (
    <Card>
      <AppText variant="heading">Lokalizacja</AppText>
      <AppText variant="muted">
        {profile.city ?? 'Miasto nieustawione'}
        {profile.district ? `, ${profile.district}` : ''}. Miasto zmienisz na stronie w kreatorze profilu.
      </AppText>
      <Field label="Adres lekcji u Ciebie (widoczny po opłaceniu)" value={address} onChangeText={setAddress} placeholder="Ulica, numer" />
      <AppText variant="label">Dojeżdżam do ucznia</AppText>
      <View style={styles.wrap}>
        {[0, 3, 5, 10, 20].map((km) => (
          <Chip key={km} label={km ? `do ${km} km` : 'nie dojeżdżam'} selected={radius === km} onPress={() => setRadius(km)} />
        ))}
      </View>
      <Button title="Zapisz lokalizację" onPress={() => send(() => apiPut('/api/v1/tutor/profile', { section: 'location', address, travelRadiusKm: radius }), onChange)} />
    </Card>
  );
}

function OnlineCard({ profile, onChange }: { profile: TutorProfileData; onChange: () => void }) {
  const [link, setLink] = useState(profile.meetingLink ?? '');
  return (
    <Card>
      <AppText variant="heading">Lekcje online</AppText>
      <AppText variant="muted">
        {profile.meetingLink
          ? 'Lekcje online prowadzą do Twojego pokoju. Uczeń widzi link tylko przy opłaconej lekcji.'
          : 'Każda lekcja online dostaje osobny pokój Jitsi. Wolisz swój Zoom, Google Meet albo Teams? Wklej stały link do swojego pokoju.'}
      </AppText>
      <Field
        label="Mój link do lekcji (opcjonalnie)"
        value={link}
        onChangeText={setLink}
        placeholder="https://zoom.us/j/… albo https://meet.google.com/…"
        keyboardType="url"
        hint="Puste = pokoje Jitsi. Zmiana obejmuje też już opłacone lekcje."
      />
      <Button title="Zapisz link" onPress={() => send(() => apiPut('/api/v1/tutor/profile', { section: 'online', meetingLink: link }), onChange)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
  photo: { width: 88, height: 88, borderRadius: 44 },
});
