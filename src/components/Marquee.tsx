import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';

/**
 * İçeriği yatayda (ya da `vertical` ile dikeyde) sonsuz döngüde kaydırır.
 * İçerik iki kez çizilir; ilk kopyanın boyu kadar kaydırınca başa sarar,
 * böylece dikiş yeri görünmez. "Hareketi azalt" açıksa durağan kalır.
 */
export function Marquee({
  children,
  speed = 30,
  reverse = false,
  vertical = false,
  style,
}: {
  children: ReactNode;
  /** Saniyede piksel. */
  speed?: number;
  reverse?: boolean;
  /** Yatay yerine dikey kaydır (yukarı; `reverse` ile aşağı). */
  vertical?: boolean;
  style?: ViewStyle;
}) {
  // Kaydırma eksenindeki içerik boyu (yatayda genişlik, dikeyde yükseklik).
  const [width, setWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [x] = useState(() => new Animated.Value(0));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!width || reduceMotion) return;
    x.setValue(reverse ? -width : 0);
    const anim = Animated.loop(
      Animated.timing(x, {
        toValue: reverse ? 0 : -width,
        duration: (width / speed) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [width, speed, reverse, reduceMotion, x]);

  const track = vertical ? styles.col : styles.row;

  return (
    <View style={[styles.clip, style]}>
      <Animated.View style={[track, { transform: [vertical ? { translateY: x } : { translateX: x }] }]}>
        <View
          style={track}
          onLayout={(e) => setWidth(vertical ? e.nativeEvent.layout.height : e.nativeEvent.layout.width)}
        >
          {children}
        </View>
        <View style={track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {children}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignSelf: 'flex-start' },
  col: { flexDirection: 'column', alignSelf: 'stretch' },
});
