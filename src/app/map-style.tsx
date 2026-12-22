import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Button, Muted, Screen, Title, colors } from '../components/ui';
import type { MapStyle } from '../lib/compass';
import { contentLang } from '../i18n/langs';
import { useApp } from '../state/AppState';

/**
 * Harita seçimi: Pusula kartının çizeceği harita.
 * - Normal: kartın mevcut haritası (açık renkler, Seyir ve yukarıdan yürüyüş görünümleri).
 * - Şölen: sade, düz zemin üzerinde net güzergâh; yalnız duraklar özenle modellenmiş 3B
 *   yapılar. Haliç'te vapurlar, köprüde balıkçılar; durakta kamera yapının etrafında döner.
 * Seçim cihazda saklanır; yürüyüş ekranı karta `0x0D View` ile bildirir.
 */
export default function MapStyleScreen() {
  const { profile, mapStyle, setMapStyle } = useApp();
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
        <Button label={TEXT.done[lang]} onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}

const TEXT: Record<'title' | 'lead' | 'done', Record<'tr' | 'en', string>> = {
  title: { tr: 'Harita seçimi', en: 'Choose the map' },
  lead: {
    tr: 'Pusulanın ekranında hangi harita çizilsin? Yürüyüş sırasında da değiştirebilirsin.',
    en: 'Which map should the compass draw? You can change it during the walk too.',
  },
  done: { tr: 'Tamam', en: 'Done' },
};

const CHOICES: {
  style: MapStyle;
  image: number;
  name: Record<'tr' | 'en', string>;
  about: Record<'tr' | 'en', string>;
}[] = [
  {
    style: 'normal',
    image: require('../../assets/map-normal.png'),
    name: { tr: 'Normal harita', en: 'Standard map' },
    about: {
      tr: 'Bütün binalar 3B. Seyir (arkadan takip) ve yukarıdan yürüyüş görünümleri.',
      en: 'Every building in 3D. Chase and top-down walking views.',
    },
  },
  {
    style: 'solen',
    image: require('../../assets/map-solen.png'),
    name: { tr: 'Şölen haritası', en: 'Showcase map' },
    about: {
      tr: 'Düz, renkli zeminde net güzergâh; yalnız duraklar 3B ve özenle modellenmiş: Ayasofya, Yeni Cami, Galata Köprüsü’nde balıkçılar, Haliç’te vapurlar. Durakta kamera yapının etrafında döner.',
      en: 'A clear route on flat, colourful ground; only the stops rise in 3D, carefully modelled: Hagia Sophia, the New Mosque, anglers on Galata Bridge, ferries on the Golden Horn. At a stop the camera circles the building.',
    },
  },
];

const styles = StyleSheet.create({
  scroll: { gap: 16, paddingBottom: 32 },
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
