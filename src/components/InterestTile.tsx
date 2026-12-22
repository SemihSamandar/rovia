import { StyleSheet, Text } from 'react-native';
import type { Interest } from '../lib/types';
import { InterestIcon } from './InterestIcon';
import { Pressable } from './Pressable';
import { colors } from './ui';

/**
 * İlgi alanı kutusu: ortada büyük çizgi ikon, altında ad. Zeminsiz, ince çerçeveli kare;
 * seçilince kutu bordoya döner ve ikon krem çizilir.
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
        color={active ? colors.bg : colors.ink}
        accent={colors.brand}
        background={active ? colors.ink : colors.bg}
      />
      <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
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
  tileActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  label: { fontSize: 17, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  labelActive: { color: colors.bg },
});
