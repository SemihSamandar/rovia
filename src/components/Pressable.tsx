import * as Haptics from 'expo-haptics';
import { Pressable as RNPressable, type GestureResponderEvent, type PressableProps } from 'react-native';

/**
 * Uygulamadaki tüm basılabilir öğelerin ortak bileşeni: her basışta hafif bir
 * titreşimle geri bildirim verir. react-native'in Pressable'ı yerine bunu kullanın.
 * Devre dışı öğelerde onPress çağrılmadığı için titreşim de olmaz.
 */
export function Pressable({ onPress, ...rest }: PressableProps) {
  const handlePress = (e: GestureResponderEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onPress?.(e);
  };
  return <RNPressable {...rest} onPress={onPress ? handlePress : undefined} />;
}
