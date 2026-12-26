import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeviceStage, type DeviceScene } from '../../components/DeviceStage';
import { Button, Heading, IconButton, colors } from '../../components/ui';
import { useApp } from '../../state/AppState';
import { useDevice } from '../../state/Device';

/**
 * Damla'yı bağla: tanıtım → arama → bulundu → hazır; olmazsa nedeni ve ne yapılacağı.
 * Damla olmadan devam etmek her adımda açık.
 */
export default function ConnectScreen() {
  const { t } = useApp();
  const { status, problem, connect, disconnect, simulate } = useDevice();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // "Bulundu" sahnesi bitti mi; ekran zaten bağlıyken açıldıysa kutlama yok.
  const [greeted, setGreeted] = useState(status === 'on');
  const ready = status === 'on' && greeted;
  const onFoundEnd = useCallback(() => setGreeted(true), []);

  // Aranırken ekrandan çıkılırsa arama da bırakılır.
  const leaving = useRef({ status, disconnect });
  useEffect(() => {
    leaving.current = { status, disconnect };
  });
  useEffect(
    () => () => {
      if (leaving.current.status === 'searching') leaving.current.disconnect().catch(() => undefined);
    },
    [],
  );

  const scene: DeviceScene =
    status === 'searching' ? 'searching' : status === 'on' ? (greeted ? 'on' : 'found') : problem ? 'off' : 'idle';

  const [title, body] =
    status === 'searching'
      ? [t.pairSearching, t.pairSearchingBody]
      : status === 'on'
        ? greeted
          ? [t.pairReady, t.pairReadyBody]
          : [t.pairFound, '']
        : problem === 'bluetooth-off'
          ? [t.pairBtOff, t.pairBtOffBody]
          : problem === 'denied'
            ? [t.pairDenied, t.pairDeniedBody]
            : problem
              ? [t.pairMissing, t.pairMissingBody]
              : [t.pairTitle, t.pairBody];

  const start = () => {
    setGreeted(false);
    connect();
  };
  const leave = () => router.back();

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.topRow}>
        <IconButton name="close" label={t.close} onPress={leave} />
      </View>

      <View style={styles.stage}>
        <DeviceStage scene={scene} height={Math.min(height * 0.44, width * 1.1)} onFoundEnd={onFoundEnd} />
      </View>

      <View style={styles.text} accessibilityLiveRegion="polite">
        <Heading style={styles.title}>{title}</Heading>
        <Text style={styles.body}>{body}</Text>
      </View>

      <View style={styles.actions}>
        {status === 'searching' ? (
          <Button variant="outline" label={t.cancel} onPress={disconnect} />
        ) : status === 'on' ? (
          <Button label={t.goOn} disabled={!ready} onPress={leave} />
        ) : problem === 'denied' ? (
          <Button label={t.openSettings} onPress={() => Linking.openSettings()} />
        ) : (
          <Button label={problem ? t.retry : t.pairStart} onPress={start} />
        )}
        {/* Yer hep ayrılı: durum değişince düğmeler zıplamasın. */}
        <View style={styles.second}>
          {status !== 'on' && <Button variant="plain" label={t.pairSkip} onPress={leave} />}
        </View>
        {simulate && (
          <View style={styles.second}>
            {status !== 'on' && status !== 'searching' && (
              <Button
                variant="plain"
                label="Bağlantıyı taklit et (geliştirme)"
                onPress={() => {
                  setGreeted(false);
                  simulate();
                }}
              />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topRow: { height: 52, justifyContent: 'center', paddingHorizontal: 12 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { minHeight: 132, paddingHorizontal: 32, alignItems: 'center' },
  title: { fontSize: 30, lineHeight: 38, textAlign: 'center' },
  body: { marginTop: 10, fontSize: 16, lineHeight: 23, textAlign: 'center', color: colors.muted },
  actions: { paddingHorizontal: 20, paddingTop: 16 },
  second: { height: 52, justifyContent: 'center' },
});
