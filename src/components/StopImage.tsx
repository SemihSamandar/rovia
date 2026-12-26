import { Image, StyleSheet, View, type ImageSourcePropType, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import type { Interest } from '../lib/types';
import { InterestIcon } from './InterestIcon';
import { colors } from './ui';

/** Fotoğraf varsa o, yoksa kategorinin çizgi simgesi sade bir zeminde. */
export function StopImage({
  source,
  category,
  iconSize,
  style,
}: {
  source: ImageSourcePropType | null;
  category: Interest;
  iconSize: number;
  style: StyleProp<ViewStyle>;
}) {
  if (source) return <Image source={source} style={[style as StyleProp<ImageStyle>, styles.photo]} resizeMode="cover" fadeDuration={0} />;
  return (
    <View style={[style, styles.art]}>
      <InterestIcon id={category} size={iconSize} color={colors.ink} accent={colors.brand} background={colors.accentSoft} />
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: colors.accentSoft },
  art: { backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
