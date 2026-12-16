import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Muted, Screen, colors } from '../components/ui';
import { compass, Haptic, type ButtonEvent } from '../lib/compass';
import { bearing, distance, formatDistance } from '../lib/geo';
import type { LatLng } from '../lib/types';
import { useApp } from '../state/AppState';

/**
 * 02 YÜRÜ + 03 DİNLE
 * Telefon cepte: konumu izler, sıradaki durağa yön/mesafeyi pusulaya yollar.
 * Yapıya yaklaşınca hikâye kulaklıktan kendi dilinde başlar (arama yok, dokunma yok).
 * Anlatımlar uygulamayla birlikte gelir; internet çekmese de çalışır.
 */
export default function WalkScreen() {
  const { t, plan, profile } = useApp();
  const { day } = useLocalSearchParams<{ day: string }>();
  const stops = plan.find((d) => String(d.day) === day)?.stops ?? [];
  const lang = profile.lang;

  const [index, setIndex] = useState(0);
  const [pos, setPos] = useState<LatLng | null>(null);
  const [paused, setPaused] = useState(false);
  const [compassState, setCompassState] = useState<'off' | 'on' | 'missing'>('off');
  const [error, setError] = useState<string | null>(null);
  const toldStory = useRef(new Set<string>());

  const target = stops[index]?.poi;
  const dist = pos && target ? distance(pos, target) : null;
  const brg = pos && target ? bearing(pos, target) : null;

  const next = useCallback(() => {
    Speech.stop();
    setIndex((i) => i + 1);
  }, []);

  const onButton = useCallback(
    (e: ButtonEvent) => {
      if (e === 'skip' || e === 'confirm') next();
      if (e === 'pause') setPaused((p) => !p);
    },
    [next],
  );

  // Konum izleme
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError(t.locationDenied);
        return;
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 5 },
        (l) => setPos({ lat: l.coords.latitude, lng: l.coords.longitude }),
      );
    })();
    return () => sub?.remove();
  }, [t.locationDenied]);

  // Pusulaya yön/mesafe gönder
  useEffect(() => {
    if (compass.connected && brg !== null && dist !== null) compass.sendNav(brg, dist).catch(() => undefined);
  }, [brg, dist]);

  // Hikâye tetikleme (geofence)
  useEffect(() => {
    if (!target || dist === null || paused) return;
    if (dist <= target.storyRadius && !toldStory.current.has(target.id)) {
      toldStory.current.add(target.id);
      if (compass.connected) compass.vibrate(Haptic.Arrived).catch(() => undefined);
      Speech.speak(target.story[lang], { language: lang === 'tr' ? 'tr-TR' : 'en-US' });
    }
  }, [dist, target, lang, paused]);

  useEffect(() => {
    if (paused) Speech.stop();
  }, [paused]);

  useEffect(() => () => void Speech.stop(), []);

  const connect = async () => {
    try {
      await compass.connect(onButton);
      setCompassState('on');
    } catch {
      setCompassState('missing');
    }
  };

  if (!target) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <Text style={styles.big}>{t.done}</Text>
        <Button label="OK" onPress={() => router.back()} />
      </Screen>
    );
  }

  const arrived = dist !== null && dist <= target.storyRadius;

  return (
    <Screen>
      {compassState === 'on' ? (
        <Text style={styles.ok}>● {t.compassConnected}</Text>
      ) : (
        <Button label={t.connectCompass} onPress={connect} variant="ghost" />
      )}
      {compassState === 'missing' && <Muted>{t.compassMissing}</Muted>}
      {error && <Text style={{ color: colors.accent }}>{error}</Text>}

      <View style={styles.dial}>
        <Text style={[styles.arrow, { transform: [{ rotate: `${brg ?? 0}deg` }] }]}>▲</Text>
      </View>

      <Muted>
        {t.next} · {index + 1}/{stops.length}
      </Muted>
      <Text style={styles.big}>
        {target.sofra ? '🍲 ' : ''}
        {target.name[lang]}
      </Text>
      <Text style={styles.dist}>{arrived ? t.arrived : dist !== null ? formatDistance(dist) : '…'}</Text>
      {compassState === 'on' && <Muted>{t.pocketHint}</Muted>}

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button label={paused ? t.resume : t.pause} onPress={() => setPaused((p) => !p)} variant="ghost" />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t.skip} onPress={next} variant="ghost" />
        </View>
      </View>
      {target.sofra && <Button label={t.sofra} onPress={() => router.push('/sofra')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dial: {
    alignSelf: 'center',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 6,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    marginVertical: 10,
  },
  arrow: { fontSize: 72, color: colors.accent },
  big: { fontSize: 24, fontWeight: '700', color: colors.ink },
  dist: { fontSize: 36, fontWeight: '800', color: colors.accent },
  ok: { color: colors.ok, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 10 },
});
