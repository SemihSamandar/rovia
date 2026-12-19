import { Image, type ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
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
  label,
  active,
  onPress,
  role,
  disabled,
}: {
  /** İzometrik çizim (semtler) ya da hazır görsel (ilgi alanları). */
  art: IsoArt | ImageSourcePropType;
  label: string;
  active: boolean;
  onPress: () => void;
  /** Çoklu seçimde checkbox, tekli seçimde radio. */
  role: 'checkbox' | 'radio';
  disabled?: boolean;
}) {
  const iso = isIsoArt(art);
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
        <View style={[styles.art, iso ? styles.artBoxed : styles.artBare, iso && active && styles.artActive]}>
          {iso ? (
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
          ) : (
            <Image source={art} style={styles.image} resizeMode="contain" />
          )}
        </View>
      </View>
      <Text style={[styles.label, !iso && styles.labelCentered, active && styles.labelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function isIsoArt(art: IsoArt | ImageSourcePropType): art is IsoArt {
  return typeof art === 'object' && art !== null && 'shapes' in art;
}

export const ART_GRID = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
}).grid;

const styles = StyleSheet.create({
  tile: { width: '48%' },
  // Çerçeve her zaman yer kaplar (şeffaf), seçilince kırmızılaşır: içerik kaymaz.
  frame: { borderRadius: 20, borderWidth: 2.5, borderColor: 'transparent', padding: 3 },
  frameActive: { borderColor: colors.accent },
  // Dioramalar neredeyse kare; 1.1 oranıyla kutuyu doldururlar.
  art: { width: '100%', aspectRatio: 1.1, borderRadius: 15, padding: 4 },
  // İzometrik çizimler beyaz kutuda; şeffaf zeminli görseller kutusuz durur.
  artBoxed: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  artBare: { borderWidth: 1, borderColor: 'transparent' },
  image: { width: '100%', height: '100%' },
  artActive: { backgroundColor: '#FFF8F3', borderColor: '#FFF8F3' },
  label: { marginTop: 4, paddingHorizontal: 6, fontSize: 16, fontWeight: '600', color: colors.ink },
  labelCentered: { textAlign: 'center' },
  labelActive: { color: colors.accent },
});
