import { router, useCanGoBack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/AppState';
import { Button, Heading, IconButton, colors } from './ui';

/** Seyahat tercihleri akışındaki adım sayısı (tarihler, ilgi alanları, konaklama). */
export const TRIP_STEPS = 3;

/**
 * Adım ekranı: üstte geri, ilerleme ve köşe eylemi; altta tek ana düğme. Her ekranda tek soru.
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
  /** Sağ üstte küçük bir eylem (ör. menü). */
  topRight?: ReactNode;
  /** İçerik kaydırılmaz, başlığın altındaki tüm alanı kaplar (ör. harita). */
  fill?: boolean;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const canGoBack = useCanGoBack();

  const head = (
    <>
      <Heading style={styles.title}>{title}</Heading>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <View style={styles.side}>{canGoBack && <IconButton name="back" label={t.back} onPress={() => router.back()} />}</View>
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${t.step} ${step} / ${total}`}
        >
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={[styles.track, i < step && styles.trackOn]} />
          ))}
        </View>
        <View style={styles.side}>{topRight}</View>
      </View>

      {fill ? (
        <View style={[styles.body, styles.fillBody]}>
          {head}
          <View style={[styles.content, styles.fillContent]}>{children}</View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {head}
          <View style={styles.content}>{children}</View>
        </ScrollView>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        <Button label={nextLabel ?? t.nextStep} disabled={nextDisabled} loading={busy} onPress={onNext} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topRow: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  side: { width: 44, height: 44 },
  progress: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  track: { width: 28, height: 4, borderRadius: 2, backgroundColor: colors.line },
  trackOn: { backgroundColor: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
  title: { fontSize: 32, lineHeight: 40 },
  hint: { marginTop: 8, fontSize: 16, lineHeight: 23, color: colors.muted },
  content: { marginTop: 24 },
  fillBody: { flex: 1, paddingBottom: 12 },
  fillContent: { flex: 1, marginTop: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
