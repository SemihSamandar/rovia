import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { IsoArt } from './iso';
import { Pressable } from './Pressable';
import { colors } from './ui';

/**
 * Seçim akışlarındaki çizimli kart (ilgi alanları, semtler): üstte izometrik
 * diorama, altında yalnızca ad. Seçim tik yerine sofra kırmızısı çerçeveyle gösterilir.
 * İki sütunlu bir ızgarada kullanılır (ART_GRID stili).
 */
export function ArtTile({
  art,
  image,
  label,
  active,
  onPress,
  role,
  disabled,
}: {
  /** Çizim: ya izometrik diorama ya da hazır görsel. */
  art?: IsoArt;
  image?: ImageSourcePropType;
  label: string;
  active: boolean;
  onPress: () => void;
  /** Çoklu seçimde checkbox, tekli seçimde radio. */
  role: 'checkbox' | 'radio';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: active, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.frame, active && styles.frameActive]}>
        <View style={image ? styles.photo : [styles.art, active && styles.artActive]}>
          {image ? (
            <Image source={image} style={styles.image} resizeMode="contain" fadeDuration={0} />
          ) : art ? (
            <Svg width="100%" height="100%" viewBox={art.viewBox}>
              {art.shapes.map((sh, i) => (
                <Path
                  key={i}
                  d={sh.d}
                  fill={sh.fill ?? 'none'}
                  stroke={sh.stroke}
                  strokeWidth={sh.width}
                  strokeLinecap="round"
                  opacity={sh.opacity}
                />
              ))}
            </Svg>
          ) : null}
        </View>
      </View>
      <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export const ART_GRID = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
}).grid;

const styles = StyleSheet.create({
  tile: { width: '48%' },
  // Çerçeve her zaman yer kaplar (şeffaf), seçilince kırmızılaşır: içerik kaymaz.
  frame: { borderRadius: 20, borderWidth: 2.5, borderColor: 'transparent', padding: 3 },
  frameActive: { borderColor: colors.brand },
  // Dioramalar neredeyse kare; 1.1 oranıyla kutuyu doldururlar.
  art: {
    width: '100%',
    aspectRatio: 1.1,
    borderRadius: 15,
    padding: 4,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
  },
  // Hazır görseller zeminsiz: sayfanın rengi üzerinde, yalnız seçim çerçevesiyle.
  photo: { width: '100%', aspectRatio: 1.1, padding: 6 },
  image: { width: '100%', height: '100%' },
  artActive: { backgroundColor: '#FBF3DF', borderColor: '#FBF3DF' },
  label: {
    marginTop: 4,
    paddingHorizontal: 6,
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  labelActive: { color: colors.accent },
});
