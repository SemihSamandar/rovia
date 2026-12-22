import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Interest } from '../lib/types';
import { InterestIcon } from './InterestIcon';
import { Pressable } from './Pressable';
import { colors } from './ui';

/**
 * İlgi alanı kutusu: ortada büyük çizgi ikon, altında ad. Zeminsiz, ince çerçeveli kare;
 * seçilince kutu açık altın zemine ve sofra sarısı çerçeveye geçer, köşesinde onay işareti belirir.
 * Yazı ve ikon koyu kalır: seçim renkle ve işaretle anlaşılır, okunurluk değişmez.
 * İki sütunlu ızgarada kullanılır (ART_GRID).
 */
export function InterestTile({
  id,
  label,
  active,
  onPress,
}: {
  id: Interest;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, active && styles.tileActive, pressed && { opacity: 0.8 }]}
    >
      <InterestIcon
        id={id}
        size={84}
        color={colors.ink}
        accent={colors.brand}
        background={active ? colors.accentSoft : colors.bg}
      />
      {active && (
        <View style={styles.check}>
          <Svg width={14} height={14} viewBox="0 0 14 14">
            <Path d="M3 7.4l2.7 2.7L11 4.6" stroke={colors.ink} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      )}
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: '48.5%',
    // Satırda gerilmesin; yükseklik genişlikten gelsin (kare).
    alignSelf: 'flex-start',
    aspectRatio: 1,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 20,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  tileActive: { backgroundColor: colors.accentSoft, borderColor: colors.brand },
  check: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 17, fontWeight: '700', color: colors.ink, textAlign: 'center' },
});
