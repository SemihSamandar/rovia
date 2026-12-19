import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, type MapPressEvent } from 'react-native-maps';
import { AREA_ART } from '../../components/areaArt';
import { ART_GRID, ArtTile } from '../../components/ArtTile';
import { PlanningOverlay } from '../../components/PlanningOverlay';
import { Pressable } from '../../components/Pressable';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { colors } from '../../components/ui';
import { AREAS, findArea, nearestArea } from '../../data/areas';
import { POIS } from '../../data/pois';
import { contentLang } from '../../i18n/langs';
import { planTrip } from '../../lib/aiRoute';
import { DEFAULT_RADIUS_KM, placesWithin, RADIUS_OPTIONS } from '../../lib/nearby';
import type { LatLng } from '../../lib/types';
import { useApp } from '../../state/AppState';

/** Rota en az bu kadar mekândan kurulur; daha azında çap büyütülmeli. */
const MIN_PLACES = 3;

const same = (a: LatLng, b: LatLng) => Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;

/**
 * Adım 3 — Kalınan yer; ardından yapay zekâ rotayı çizer.
 * Haritaya dokunarak (ya da iğneyi sürükleyerek) nokta seçilir, çap 1–3 km.
 * Rota yalnız bu çaptaki mekânlardan kurulur ve her gün bu noktadan başlar.
 * Altındaki semt kartları hızlı seçimdir: iğneyi semtin merkezine taşır.
 */
export default function TripAreaStep() {
  const { t, profile, setProfile, setPlan } = useApp();
  const lang = contentLang(profile.lang);
  const [point, setPoint] = useState<LatLng>(() => profile.stayPoint ?? findArea(profile.stayArea));
  const [radiusKm, setRadiusKm] = useState(profile.radiusKm ?? DEFAULT_RADIUS_KM);
  const [busy, setBusy] = useState(false);
  const mapRef = useRef<MapView>(null);

  const inRadius = useMemo(() => placesWithin(POIS, point, radiusKm), [point, radiusKm]);
  const enough = inRadius.length >= MIN_PLACES;

  const move = (p: LatLng, recenter = false) => {
    if (busy) return;
    setPoint(p);
    if (recenter) mapRef.current?.animateCamera({ center: { latitude: p.lat, longitude: p.lng } }, { duration: 400 });
  };
  const onMapPress = (e: MapPressEvent) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    move({ lat: latitude, lng: longitude });
  };

  const submit = async () => {
    setBusy(true);
    const next = { ...profile, stayArea: nearestArea(point).id, stayPoint: point, radiusKm };
    setProfile(next);
    try {
      const { plan } = await planTrip(next);
      setPlan(plan);
      router.push('/plan');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepScreen
      step={3}
      total={TRIP_STEPS}
      title={t.areaTitle}
      hint={t.areaHint}
      nextLabel={t.makePlan}
      nextDisabled={!enough}
      busy={busy}
      onNext={submit}
    >
      <View style={styles.mapBox}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={{ latitude: point.lat, longitude: point.lng, latitudeDelta: 0.045, longitudeDelta: 0.045 }}
          onPress={onMapPress}
          showsPointsOfInterests={false}
          pitchEnabled={false}
          rotateEnabled={false}
        >
          <Circle
            center={{ latitude: point.lat, longitude: point.lng }}
            radius={radiusKm * 1000}
            strokeColor={colors.accent}
            strokeWidth={2}
            fillColor="rgba(196, 85, 45, 0.12)"
          />
          {inRadius.map((p) => (
            <Marker
              key={p.id}
              coordinate={{ latitude: p.lat, longitude: p.lng }}
              title={p.name[lang]}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <View style={styles.poiDot} />
            </Marker>
          ))}
          <Marker
            coordinate={{ latitude: point.lat, longitude: point.lng }}
            pinColor={colors.accent}
            draggable
            onDragEnd={(e) => move({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })}
          />
        </MapView>
      </View>

      <Text style={styles.section}>{t.radiusTitle}</Text>
      <View style={styles.chips}>
        {RADIUS_OPTIONS.map((km) => (
          <Pressable
            key={km}
            accessibilityRole="radio"
            accessibilityState={{ checked: km === radiusKm, disabled: busy }}
            disabled={busy}
            onPress={() => setRadiusKm(km)}
            style={[styles.chip, km === radiusKm && styles.chipActive]}
          >
            <Text style={[styles.chipText, km === radiusKm && styles.chipTextActive]}>{km} km</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[styles.count, !enough && styles.countWarn]}>
        {enough ? t.placesInRadius.replace('{n}', String(inRadius.length)) : t.tooFewPlaces}
      </Text>

      <Text style={styles.section}>{t.quickAreas}</Text>
      <View style={ART_GRID}>
        {AREAS.map((a) => (
          <ArtTile
            key={a.id}
            role="radio"
            art={AREA_ART[a.id]}
            label={a.name}
            active={same(a, point)}
            disabled={busy}
            onPress={() => move({ lat: a.lat, lng: a.lng }, true)}
          />
        ))}
      </View>
      <PlanningOverlay visible={busy} />
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  mapBox: { height: 320, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  poiDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: '#fff',
  },
  section: { marginTop: 20, marginBottom: 8, fontSize: 16, fontWeight: '700', color: colors.ink },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  chipActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  chipTextActive: { color: colors.accent },
  count: { marginTop: 8, fontSize: 14, color: colors.muted },
  countWarn: { color: colors.accent },
});
