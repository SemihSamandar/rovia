import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Marquee } from '../components/Marquee';
import { SignInButtons } from '../components/SignInButtons';
import { BRAND_FONT, colors } from '../components/ui';
import { PHOTOS_BOTTOM, PHOTOS_TOP, type Photo } from '../data/photos';
import { useApp } from '../state/AppState';

// Mozaik: üç sütun, ortadaki ters yönde ve her biri farklı hızda akar.
const ALL_PHOTOS = [...PHOTOS_TOP, ...PHOTOS_BOTTOM];
const COLUMNS: { photos: Photo[]; speed: number; reverse?: boolean }[] = [
  { photos: ALL_PHOTOS.filter((_, i) => i % 3 === 0), speed: 18 },
  { photos: ALL_PHOTOS.filter((_, i) => i % 3 === 1), speed: 14, reverse: true },
  { photos: ALL_PHOTOS.filter((_, i) => i % 3 === 2), speed: 22 },
];
const GAP = 10;
const TILT = '-7deg';
// Eğik sütunlar ekran kenarında boşluk bırakmasın diye iki yandan taşar.
const BLEED = 36;

/**
 * Açılış ekranı (mozaik): üstte eğik, zıt yönlerde akan fotoğraf sütunları
 * aşağıda zemin rengine doğru erir; altta logo, slogan ve giriş yöntemleri.
 */
export default function OnboardingScreen() {
  const { t } = useApp();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const colWidth = (width + BLEED * 2 - GAP * 2) / 3;

  return (
    <View style={styles.root}>
      {/* Akan fotoğraf sütunları */}
      <View style={styles.mosaic} pointerEvents="none">
        <View style={styles.columns}>
          {COLUMNS.map((c, i) => (
            <Marquee key={i} vertical speed={c.speed} reverse={c.reverse} style={{ width: colWidth, height: '100%' }}>
              {c.photos.map((p) => (
                <Image
                  key={p.key}
                  source={{ uri: p.uri }}
                  style={[styles.photo, { height: colWidth * 1.3 }]}
                  accessibilityLabel={p.label}
                />
              ))}
            </Marquee>
          ))}
        </View>
        {/* Zemine doğru eriyen geçiş */}
        <View style={styles.fade} />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.logo}>SOFRAM</Text>
        <Text style={styles.tagline}>{t.onb2Title}</Text>

        <View style={styles.footer}>
          <SignInButtons />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  // Alt bloğun üstünde kalan tüm alanı doldurur; taşan sütunlar burada kırpılır.
  mosaic: { flex: 1, overflow: 'hidden' },
  columns: {
    position: 'absolute',
    top: -80,
    bottom: -80,
    left: -BLEED,
    right: -BLEED,
    flexDirection: 'row',
    gap: GAP,
    transform: [{ rotate: TILT }],
  },
  photo: { width: '100%', marginBottom: GAP, borderRadius: 18, backgroundColor: colors.accentSoft },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '42%',
    // Alt kenarda tam zemin rengi: fotoğraflarla logo arasında sert çizgi kalmaz.
    backgroundImage: `linear-gradient(to bottom, rgba(251,246,238,0) 0%, rgba(251,246,238,0.85) 60%, ${colors.bg} 92%)`,
  },
  bottom: { backgroundColor: colors.bg },
  logo: {
    paddingHorizontal: 24,
    fontFamily: BRAND_FONT,
    fontSize: 46,
    fontWeight: '700',
    letterSpacing: 5,
    color: colors.accent,
  },
  tagline: {
    paddingHorizontal: 24,
    marginTop: 4,
    fontFamily: BRAND_FONT,
    fontStyle: 'italic',
    fontSize: 21,
    lineHeight: 28,
    color: colors.ink,
  },
  footer: { paddingHorizontal: 20, paddingTop: 22 },
});
