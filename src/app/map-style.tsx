import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Button, Chip, Muted, Screen, Title, colors } from '../components/ui';
import type { MapLight, MapStyle } from '../lib/compass';
import { contentLang } from '../i18n/langs';
import { useApp } from '../state/AppState';

/**
 * Harita seçimi: Pusula kartının çizeceği harita ve ışığı.
 * - 3B: kartın mevcut haritası. Bütün binalar 3B, arkadan takip kamerası.
 * - 8-bit: düz, renkli zemin üzerinde net güzergâh; yalnız duraklar özenle modellenmiş 3B
 *   yapılar. Haliç'te vapurlar, köprüde balıkçılar; durakta kamera yapının etrafında döner.
 * - Işık: saate göre (otomatik), gündüz ya da gece. İki haritada da geçerli.
 * Seçimler cihazda saklanır; yürüyüş ekranı karta `0x0D View` ve `0x0C Theme` ile bildirir.
 */
export default function MapStyleScreen() {
  const { profile, mapStyle, setMapStyle, mapLight, setMapLight } = useApp();
  const lang = contentLang(profile.lang);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Title>{TEXT.title[lang]}</Title>
        <Muted>{TEXT.lead[lang]}</Muted>
        {CHOICES.map((c) => {
          const active = mapStyle === c.style;
          return (
            <Pressable
              key={c.style}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={c.name[lang]}
              onPress={() => setMapStyle(c.style)}
              style={[styles.card, active && styles.cardActive]}
            >
              <Image source={c.image} style={styles.preview} />
              <View style={styles.body}>
                <View style={styles.head}>
                  <Text style={styles.name}>{c.name[lang]}</Text>
                  <View style={[styles.radio, active && styles.radioActive]}>
                    {active && <View style={styles.radioDot} />}
                  </View>
                </View>
                <Text style={styles.about}>{c.about[lang]}</Text>
              </View>
            </Pressable>
          );
        })}
        <Text style={styles.section}>{TEXT.light[lang]}</Text>
        <View style={styles.lights}>
          {LIGHTS.map((l) => (
            <Chip key={l.light} label={l.name[lang]} active={mapLight === l.light} onPress={() => setMapLight(l.light)} />
          ))}
        </View>
        <Muted>{TEXT.lightHint[lang]}</Muted>
        <Button label={TEXT.done[lang]} onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}

const TEXT: Record<'title' | 'lead' | 'done' | 'light' | 'lightHint', Record<'tr' | 'en', string>> = {
  title: { tr: 'Harita seçimi', en: 'Choose the map' },
  lead: {
    tr: 'Pusulanın ekranında hangi harita çizilsin? Yürüyüş sırasında da değiştirebilirsin.',
    en: 'Which map should the compass draw? You can change it during the walk too.',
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

const CHOICES: {
  style: MapStyle;
  image: number;
  name: Record<'tr' | 'en', string>;
  about: Record<'tr' | 'en', string>;
}[] = [
  {
    style: 'normal',
    image: require('../../assets/map-normal.png'),
    name: { tr: '3B harita', en: '3D map' },
    about: {
      tr: 'Bütün binalar 3B, arkadan takip kamerası. Binalar alçak durur; güzergâh ve konumun hep görünür.',
      en: 'Every building in 3D, chase camera. Buildings stand low, so the route and your position always show.',
    },
  },
  {
    style: 'solen',
    image: require('../../assets/map-solen.png'),
    name: { tr: '8-bit harita', en: '8-bit map' },
    about: {
      tr: 'Düz, renkli zeminde net güzergâh; yalnız duraklar 3B ve özenle modellenmiş: Ayasofya, Yeni Cami, Galata Köprüsü’nde balıkçılar, Haliç’te vapurlar. Durakta kamera yapının etrafında döner.',
      en: 'A clear route on flat, colourful ground; only the stops rise in 3D, carefully modelled: Hagia Sophia, the New Mosque, anglers on Galata Bridge, ferries on the Golden Horn. At a stop the camera circles the building.',
    },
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
  cardActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  preview: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#0D1B2A' },
  body: { flex: 1, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 19, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  about: { fontSize: 14, lineHeight: 20, color: colors.muted },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: colors.accent },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
});
