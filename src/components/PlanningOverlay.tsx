import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '../state/AppState';
import { GULLS, SKETCH, SKETCH_VIEWBOX } from './istanbulSketch';
import { BRAND_FONT, colors } from './ui';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** En uzun alt çizgiden (kıyı, ~344) biraz fazla: çizgi bu uzunlukta "akar". */
const DASH = 420;
const TONE = {
  ink: colors.ink,
  accent: colors.accent,
  muted: colors.muted,
} as const;
const DRAW_MS = 3600;
const HOLD_MS = 4200;
const STEP_MS = 2800;

/**
 * Yapay zekâ rotayı hazırlarken tam ekran bekleme: İstanbul silüeti çizilerek
 * belirir, martılar süzülür, altında ne yapıldığını anlatan cümleler döner.
 */
export function PlanningOverlay({ visible }: { visible: boolean }) {
  const { t } = useApp();
  const { width } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [sketchOpacity] = useState(() => new Animated.Value(1));
  const [gull] = useState(() => new Animated.Value(0));
  const [stepOpacity] = useState(() => new Animated.Value(1));
  const [step, setStep] = useState(0);
  const [dots] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let loops: Animated.CompositeAnimation[] = [];

    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        progress.setValue(1);
        return;
      }
      progress.setValue(0);
      sketchOpacity.setValue(1);
      // Çiz → bekle → sil → yeniden çiz. SVG özellikleri yerel sürücüde canlanamaz.
      const draw = Animated.loop(
        Animated.sequence([
          Animated.timing(progress, {
            toValue: 1,
            duration: DRAW_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.delay(HOLD_MS),
          Animated.timing(sketchOpacity, {
            toValue: 0,
            duration: 500,
            useNativeDriver: false,
          }),
          Animated.timing(progress, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(sketchOpacity, {
            toValue: 1,
            duration: 0,
            useNativeDriver: false,
          }),
        ]),
      );
      const float = Animated.loop(
        Animated.sequence([
          Animated.timing(gull, {
            toValue: 1,
            duration: 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(gull, {
            toValue: 0,
            duration: 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      const pulse = Animated.loop(
        Animated.timing(dots, {
          toValue: 3,
          duration: 1500,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loops = [draw, float, pulse];
      loops.forEach((l) => l.start());
    });

    // Alt yazı: kısa bir solmayla sıradaki cümleye geçer.
    const timer = setInterval(() => {
      Animated.timing(stepOpacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => {
        setStep((s) => s + 1);
        Animated.timing(stepOpacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }).start();
      });
    }, STEP_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
      loops.forEach((l) => l.stop());
    };
  }, [visible, progress, sketchOpacity, gull, stepOpacity, dots]);

  const w = Math.min(width - 48, 380);
  const h = (w * 220) / 360;
  const steps = t.cookingSteps;

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent>
      <View style={styles.root} accessibilityLiveRegion="polite">
        <Text style={styles.logo}>SOFRAM</Text>

        <View style={styles.stage}>
          {/* Eskizin arkasında sofra kırmızısının açık tonunda sıcak bir hale */}
          <View style={[styles.halo, { width: w * 0.86, height: w * 0.86, borderRadius: w * 0.43 }]} />
          <Animated.View style={{ width: w, height: h, opacity: sketchOpacity }}>
            <Svg width={w} height={h} viewBox={SKETCH_VIEWBOX}>
              {SKETCH.map((s, i) => (
                <AnimatedPath
                  key={i}
                  d={s.d}
                  fill="none"
                  stroke={TONE[s.tone ?? 'ink']}
                  strokeWidth={s.width ?? 1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={[DASH, DASH]}
                  strokeDashoffset={progress.interpolate({
                    inputRange: [s.at, Math.min(1, s.at + 0.3)],
                    outputRange: [DASH, 0],
                    extrapolate: 'clamp',
                  })}
                />
              ))}
            </Svg>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  transform: [
                    {
                      translateY: gull.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, -5],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Svg width={w} height={h} viewBox={SKETCH_VIEWBOX}>
                <Path d={GULLS} fill="none" stroke={colors.muted} strokeWidth={1.4} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </Animated.View>
        </View>

        <Text style={styles.title}>{t.cookingTitle}</Text>
        <View style={styles.rule} />
        <Animated.Text style={[styles.step, { opacity: stepOpacity }]}>{steps[step % steps.length]}</Animated.Text>

        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                {
                  opacity: dots.interpolate({
                    inputRange: [i, i + 0.5, i + 1],
                    outputRange: [0.25, 1, 0.25],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            />
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logo: {
    position: 'absolute',
    top: 72,
    fontFamily: BRAND_FONT,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 5,
    color: colors.accent,
  },
  stage: { alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    backgroundColor: colors.accentSoft,
    opacity: 0.55,
  },
  rule: {
    width: 36,
    height: 2,
    borderRadius: 1,
    marginTop: 16,
    backgroundColor: colors.accent,
  },
  dots: { flexDirection: 'row', gap: 8, marginTop: 28 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  title: {
    marginTop: 40,
    fontFamily: BRAND_FONT,
    fontStyle: 'italic',
    fontSize: 27,
    lineHeight: 34,
    textAlign: 'center',
    color: colors.ink,
  },
  step: {
    marginTop: 14,
    minHeight: 22,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.muted,
  },
});
