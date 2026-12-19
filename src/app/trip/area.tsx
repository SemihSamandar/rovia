import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Circle, Marker, type MapPressEvent } from 'react-native-maps';
import { searchPlaces, type PlaceResult } from '../../../modules/rovia-directions';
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
import { autoRadiusKm, placesWithin } from '../../lib/nearby';
import type { LatLng } from '../../lib/types';
import { useApp } from '../../state/AppState';

/** Rota en az bu kadar mekândan kurulur; daha azında çap büyütülmeli. */
const MIN_PLACES = 3;

const same = (a: LatLng, b: LatLng) => Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;

/**
 * Adım 3 — Kalınan yer; ardından yapay zekâ rotayı çizer.
 * Nokta üç yoldan seçilir: arama (otel, adres, yer), "Konumumu kullan" ya da haritaya
 * dokunmak / iğneyi sürüklemek. Çapı uygulama belirler (gün sayısına yetecek en dar çap);
 * rota yalnız bu çaptaki mekânlardan kurulur ve her gün bu noktadan başlar.
 * Altındaki semt kartları hızlı seçimdir: iğneyi semtin merkezine taşır.
 */
export default function TripAreaStep() {
  const { t, profile, setProfile, setPlan } = useApp();
  const lang = contentLang(profile.lang);
  const [point, setPoint] = useState<LatLng>(() => profile.stayPoint ?? findArea(profile.stayArea));
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);
  const mapRef = useRef<MapView>(null);

  const radiusKm = useMemo(() => autoRadiusKm(POIS, point, profile.days), [point, profile.days]);
  const inRadius = useMemo(() => placesWithin(POIS, point, radiusKm), [point, radiusKm]);
  const enough = inRadius.length >= MIN_PLACES;

  const move = (p: LatLng, recenter = false) => {
    if (busy) return;
    setPoint(p);
    if (recenter) mapRef.current?.animateCamera({ center: { latitude: p.lat, longitude: p.lng } }, { duration: 400 });
  };

  // Yazdıkça ara (kısa bir bekleme ile); eski sorgunun geç gelen cevabı yenisini ezmesin.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      const found = await searchPlaces(q, { latitude: point.lat, longitude: point.lng });
      if (live) {
        setResults(found);
        setSearching(false);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // Nokta değişince yeniden aramaya gerek yok; yalnız sorgu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const onQueryChange = (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) {
      setResults(null);
      setSearching(false);
    }
  };

  const pickResult = (r: PlaceResult) => {
    setQuery(r.name);
    setResults(null);
    move({ lat: r.latitude, lng: r.longitude }, true);
  };

  const locateMe = async () => {
    if (busy || locating) return;
    setLocating(true);
    setLocError(false);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocError(true);
        return;
      }
      const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      move({ lat: here.coords.latitude, lng: here.coords.longitude }, true);
    } catch {
      setLocError(true);
    } finally {
      setLocating(false);
    }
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
      <TextInput
        style={styles.search}
        value={query}
        onChangeText={onQueryChange}
        placeholder={t.searchPlace}
        placeholderTextColor={colors.muted}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
        editable={!busy}
      />
      {(searching || results) && (
        <View style={styles.results}>
          {searching && !results ? (
            <ActivityIndicator style={{ padding: 12 }} color={colors.accent} />
          ) : results && results.length === 0 ? (
            <Text style={styles.resultEmpty}>{t.noResults}</Text>
          ) : (
            results?.map((r, i) => (
              <Pressable
                key={`${r.latitude},${r.longitude},${i}`}
                onPress={() => pickResult(r)}
                style={({ pressed }) => [styles.result, i > 0 && styles.resultLine, pressed && { opacity: 0.6 }]}
              >
                <Text style={styles.resultName} numberOfLines={1}>
                  {r.name}
                </Text>
                {!!r.address && (
                  <Text style={styles.resultAddress} numberOfLines={1}>
                    {r.address}
                  </Text>
                )}
              </Pressable>
            ))
          )}
        </View>
      )}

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
        <Pressable
          accessibilityRole="button"
          disabled={busy || locating}
          onPress={locateMe}
          style={({ pressed }) => [styles.locate, pressed && { opacity: 0.8 }]}
        >
          {locating ? <ActivityIndicator size="small" color={colors.accent} /> : null}
          <Text style={styles.locateText}>📍 {t.useMyLocation}</Text>
        </Pressable>
      </View>
      {locError && <Text style={styles.countWarn}>{t.locationDenied}</Text>}

      <Text style={[styles.count, !enough && styles.countWarn]}>
        {enough
          ? t.placesInRadius.replace('{n}', String(inRadius.length)).replace('{r}', radiusKm.toLocaleString(profile.lang))
          : t.tooFewPlaces}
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
  search: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 8,
  },
  results: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
    marginBottom: 8,
    overflow: 'hidden',
  },
  result: { paddingHorizontal: 14, paddingVertical: 10 },
  resultLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  resultName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  resultAddress: { fontSize: 13, color: colors.muted, marginTop: 2 },
  resultEmpty: { padding: 14, fontSize: 14, color: colors.muted },
  locate: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  locateText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  section: { marginTop: 20, marginBottom: 8, fontSize: 16, fontWeight: '700', color: colors.ink },
  count: { marginTop: 8, fontSize: 14, color: colors.muted },
  countWarn: { color: colors.accent },
});
