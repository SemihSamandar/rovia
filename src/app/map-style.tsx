import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Chip, Muted, Screen, Title, colors } from '../components/ui';
import type { MapLight } from '../lib/compass';
import { contentLang } from '../i18n/langs';
import { useApp } from '../state/AppState';

/**
 * Kart haritası: Pusula'nın çizdiği haritayı tanıtır ve ışığını seçtirir.
 * Kartta tek harita vardır; üç çerçevesi (yürüyüş, bütün rota, yakından) karttaki BOOT
 * düğmesine çift basınca değişir. Işık cihazda saklanır; yürüyüş ekranı karta `0x0C Theme` ile bildirir.
 */
export default function MapStyleScreen() {
  const { profile, mapLight, setMapLight } = useApp();
  const lang = contentLang(profile.lang);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Title>{TEXT.title[lang]}</Title>
        <Muted>{TEXT.lead[lang]}</Muted>
        {FRAMES.map((f) => (
          <View key={f.name.en} style={styles.card}>
            <Image source={f.image} style={styles.preview} />
            <View style={styles.body}>
              <Text style={styles.name}>{f.name[lang]}</Text>
              <Text style={styles.about}>{f.about[lang]}</Text>
            </View>
          </View>
        ))}
        <Muted>{TEXT.button[lang]}</Muted>
        <Text style={styles.section}>{TEXT.light[lang]}</Text>
        <View style={styles.lights}>
          {LIGHTS.map((l) => (
            <Chip key={l.light} label={l.name[lang]} active={mapLight === l.light} onPress={() => setMapLight(l.light)} />
          ))}
        </View>
        <Muted>{TEXT.lightHint[lang]}</Muted>
        <Muted>© OpenStreetMap contributors (ODbL)</Muted>
        <Button label={TEXT.done[lang]} onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}

const TEXT: Record<'title' | 'lead' | 'button' | 'done' | 'light' | 'lightHint', Record<'tr' | 'en', string>> = {
  title: { tr: 'Kart haritası', en: 'Card map' },
  lead: {
    tr: 'Pusula, İstanbul’un maketini çizer. Sen hep ekranın aynı noktasındasın, rota hep görünür.',
    en: 'The compass draws a model of Istanbul. You are always at the same spot, and the route is always visible.',
  },
  button: {
    tr: 'Karttaki düğmeye çift basınca görünüm değişir.',
    en: 'Press the button on the card twice to change the view.',
  },
  done: { tr: 'Tamam', en: 'Done' },
  light: { tr: 'Işık', en: 'Light' },
  lightHint: {
    tr: 'Otomatik: gündüz saatlerinde aydınlık, akşam gün batımı, gece karanlık harita.',
    en: 'Auto: a bright map by day, sunset tones in the evening, a dark map at night.',
  },
};

const LIGHTS: { light: MapLight; name: Record<'tr' | 'en', string> }[] = [
  { light: 'auto', name: { tr: 'Otomatik', en: 'Auto' } },
  { light: 'day', name: { tr: 'Gündüz', en: 'Day' } },
  { light: 'night', name: { tr: 'Gece', en: 'Night' } },
];

const FRAMES: { image: number; name: Record<'tr' | 'en', string>; about: Record<'tr' | 'en', string> }[] = [
  {
    image: require('../../assets/map-walk.png'),
    name: { tr: 'Yürüyüş', en: 'Walking' },
    about: {
      tr: 'Gidiş yönün yukarıda. Dönüş üstte, durak ve kalan yol altta.',
      en: 'Your way ahead is up. The next turn is at the top, the stop and distance below.',
    },
  },
  {
    image: require('../../assets/map-plan.png'),
    name: { tr: 'Bütün rota', en: 'Whole route' },
    about: { tr: 'Kuzey yukarıda, tarihi yapılar büyük.', en: 'North is up, with the historic places enlarged.' },
  },
  {
    image: require('../../assets/map-portrait.png'),
    name: { tr: 'Yakından', en: 'Close up' },
    about: { tr: 'Durağın 3B modeli ağır ağır döner. Varınca kendiliğinden açılır.', en: 'The stop’s 3D model slowly turns. It opens by itself when you arrive.' },
  },
];

const styles = StyleSheet.create({
  scroll: { gap: 16, paddingBottom: 32 },
  section: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 4 },
  lights: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.line,
    padding: 12,
  },
  preview: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#0D1B2A' },
  body: { flex: 1, gap: 6 },
  name: { fontSize: 19, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  about: { fontSize: 14, lineHeight: 20, color: colors.muted },
});
