import { router, useCanGoBack } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/AppState';
import { DISPLAY_FONT, colors } from './ui';

/** Seyahat tercihleri akışındaki adım sayısı (tarihler, semtler). */
export const TRIP_STEPS = 2;
/** Kendi rotasını kuranlar için (ardından ilgi alanları ve kalınan yer). */
export const OWN_TRIP_STEPS = 4;

/** Anton'da Kiril ve Arap harfi yok: bu dillerde başlık sistem yazı tipinde kalır. */
const NO_DISPLAY_FONT = ['ru', 'ar'];

/**
 * Adım adım akış ekranı: üstte büyük başlık, altta ilerleme çubuğu ile
 * "Geri" / "İleri" — her ekranda tek bir soru.
 */
export function StepScreen({
  step,
  total,
  title,
  hint,
  children,
  nextLabel,
  nextDisabled,
  busy,
  onNext,
  topRight,
  fill,
}: {
  step: number; // 1'den başlar
  total: number;
  title: string;
  hint?: string;
  children: ReactNode;
  nextLabel?: string;
  nextDisabled?: boolean;
  busy?: boolean;
  onNext: () => void;
  /** Sağ üstte küçük bir eylem (ör. çıkış). */
  topRight?: ReactNode;
  /** İçerik kaydırılmaz, başlığın altındaki tüm alanı kaplar (ör. harita). */
  fill?: boolean;
}) {
  const { t, profile } = useApp();
  const insets = useSafeAreaInsets();
  const canGoBack = useCanGoBack();

  const head = (
    <>
      <View style={styles.topRow}>
        <Text style={styles.kicker}>
          {t.step} {step} / {total}
        </Text>
        {topRight}
      </View>
      <Text
        style={[styles.title, !NO_DISPLAY_FONT.includes(profile.lang) && { fontFamily: DISPLAY_FONT, fontWeight: 'normal' }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
      >
        {title.toLocaleUpperCase(profile.lang)}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </>
  );

  return (
    <View style={styles.root}>
      {fill ? (
        <View style={[styles.body, styles.fillBody, { paddingTop: insets.top + 24 }]}>
          {head}
          <View style={[styles.content, styles.fillContent]}>{children}</View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.body, { paddingTop: insets.top + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {head}
          <View style={styles.content}>{children}</View>
        </ScrollView>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.progress}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={styles.track}>
              <View style={[styles.fill, { width: i < step ? '100%' : '0%' }]} />
            </View>
          ))}
        </View>
        <View style={styles.actions}>
          {canGoBack ? (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}>
              {({ pressed }) => <Text style={[styles.back, pressed && { opacity: 0.6 }]}>{t.back}</Text>}
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: nextDisabled || busy }}
            disabled={nextDisabled || busy}
            onPress={onNext}
            style={({ pressed }) => [
              styles.next,
              (nextDisabled || busy) && styles.nextDisabled,
              pressed && { opacity: 0.8 },
            ]}
          >
            {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.nextText}>{nextLabel ?? t.nextStep}</Text>}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 24, paddingBottom: 24, gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontSize: 13, fontWeight: '600', color: colors.muted, letterSpacing: 0.5 },
  // Adım başlığı: sunumdaki gibi Anton, büyük harf, sofra sarısı; tek satıra sığmazsa küçülür.
  // Satır yüksekliği verilmez: sabit değer İ, Ç gibi harflerin noktasını kırpıyor.
  title: { fontSize: 44, fontWeight: '800', color: colors.brand },
  hint: { fontSize: 16, lineHeight: 22, color: colors.muted },
  content: { marginTop: 20 },
  fillBody: { flex: 1, paddingBottom: 16 },
  fillContent: { flex: 1 },

  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bg },
  progress: { flexDirection: 'row', gap: 4 },
  track: { flex: 1, height: 5, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.ink },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 14,
  },
  back: { fontSize: 16, fontWeight: '600', color: colors.ink, textDecorationLine: 'underline' },
  next: {
    minWidth: 110,
    height: 48,
    paddingHorizontal: 26,
    borderRadius: 10,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextDisabled: { backgroundColor: colors.line },
  nextText: { color: colors.ink, fontSize: 16, fontWeight: '700' },
});
