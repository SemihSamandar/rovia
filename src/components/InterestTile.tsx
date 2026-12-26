import { StyleSheet, Text, View } from 'react-native';
import type { Interest } from '../lib/types';
import { Icon } from './Icon';
import { InterestIcon } from './InterestIcon';
import { Pressable } from './Pressable';
import { colors } from './ui';

/**
 * İlgi alanı kutusu: ortada büyük çizgi ikon, altında ad. Açık zeminli, ince çerçeveli kare;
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
        size={72}
        color={colors.ink}
        accent={colors.brand}
        background={active ? colors.accentSoft : colors.surface}
      />
      {active && (
        <View style={styles.check}>
          <Icon name="check" size={16} color={colors.ink} weight={2.6} />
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
    aspectRatio: 1.1,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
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
  label: { fontSize: 16, fontWeight: '600', color: colors.ink, textAlign: 'center' },
});
