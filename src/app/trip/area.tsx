import * as Location from 'expo-location';
import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, type LatLng as MapLatLng } from 'react-native-maps';
import { resolvePlace, searchPlaces, suggestPlaces, type Coordinate } from '../../../modules/rovia-directions';
import { PlanningOverlay } from '../../components/PlanningOverlay';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { colors } from '../../components/ui';
import { findArea, nearestArea } from '../../data/areas';
import { planTrip } from '../../lib/aiRoute';
import type { LatLng } from '../../lib/types';
import { useApp } from '../../state/AppState';

/** Tarihi Yarımada ve Galata'yı birlikte gösteren açılış görünümü. */
const INITIAL_REGION = { latitude: 41.0155, longitude: 28.972, latitudeDelta: 0.03, longitudeDelta: 0.03 };
/** Arama, haritanın o an gösterdiği yerin bu kadar çevresini öne çıkarır (m); uzak yerler de çıkar. */
const SEARCH_RADIUS_M = 300_000;

/** Arama listesindeki satır: ya konumu sonradan çözülecek bir öneri (id) ya da konumu belli bir yer. */
interface Hit {
  key: string;
  name: string;
  detail: string;
  id?: string;
  at?: Coordinate;
}

/** Adresi koordinata çevirir (ilk sonuç); bulunamazsa undefined. */
async function geocodeFirst(text: string): Promise<Coordinate | undefined> {
  try {
    const [hit] = await Location.geocodeAsync(text);
    return hit ? { latitude: hit.latitude, longitude: hit.longitude } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Yazarken Apple Haritalar önerileri (otel, sokak, semt). Yerel modül yoksa (Android,
 * eski build) expo-location ile adresi koordinata çevirir; o sonuçlarda yer adı yoktur.
 */
async function findPlaces(query: string, center: Coordinate): Promise<Hit[]> {
  const native = await suggestPlaces(query, center, SEARCH_RADIUS_M);
  if (native?.length) return native.map((p) => ({ key: p.id, name: p.name, detail: p.detail, id: p.id }));
  // Öneri servisi boş dönebiliyor (kısıtlama, uzak bölge): tam aramayı, o da boşsa adres çözümlemeyi dene.
  const full = await searchPlaces(query, center, SEARCH_RADIUS_M);
  if (full?.length)
    return full.map((p, i) => ({
      key: `s${i}`,
      name: p.name,
      detail: p.detail,
      at: { latitude: p.latitude, longitude: p.longitude },
    }));
  try {
    const hits = await Location.geocodeAsync(query);
    return hits.slice(0, 5).map((h, i) => ({
      key: String(i),
      name: query,
      detail: '',
      at: { latitude: h.latitude, longitude: h.longitude },
    }));
  } catch {
    return [];
  }
}

/**
 * Adım 3 — Kalınan yer haritadan işaretlenir (her günün başlangıcı); ardından
 * yapay zekâ rotayı çizer. Yer aranabilir; haritaya dokunmak ya da iğneyi
 * sürüklemek de yeri değiştirir. İğnenin en yakın semti planlayıcıya da gider.
 */
export default function TripAreaStep() {
  const { t, profile, setProfile, setPlan } = useApp();
  const mapRef = useRef<MapView>(null);
  const [pin, setPin] = useState<LatLng>(() => {
    const a = findArea(profile.stayArea);
    return profile.stay ?? { lat: a.lat, lng: a.lng };
  });
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Arama kutusu açık: boşken de liste "Konumunu kullan" satırıyla görünür. */
  const [focused, setFocused] = useState(false);
  const [locating, setLocating] = useState(false);
  /** İzin verildiyse haritada kullanıcının mavi noktası da görünür. */
  const [showsUser, setShowsUser] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  /** Kutuya seçilen yerin adını biz yazınca yeniden arama yapılmasın. */
  const skipSearch = useRef(false);
  /** Haritanın gösterdiği yerin merkezi: arama önce buranın çevresine bakar. */
  const mapCenter = useRef<Coordinate>({ latitude: pin.lat, longitude: pin.lng });
  const area = nearestArea(pin);
  const listOpen = results !== null || (focused && query.trim().length < 2);

  // Yazmayı bırakınca ara; eski sorgunun geç gelen cevabı yenisini ezmesin.
  useEffect(() => {
    const q = query.trim();
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    if (q.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      const found = await findPlaces(q, mapCenter.current);
      if (!live) return;
      setResults(found);
      setSearching(false);
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);

  const onChangeQuery = (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) {
      setResults(null);
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setQuery('');
    setResults(null);
    setSearching(false);
  };

  const closeList = () => {
    Keyboard.dismiss();
    inputRef.current?.blur();
    setFocused(false);
    setResults(null);
  };

  const moveTo = (at: Coordinate) => {
    setPin({ lat: at.latitude, lng: at.longitude });
    // Apple haritası `zoom`u yok sayar; yakınlaşma bölge boyutuyla verilir (~600 m).
    mapRef.current?.animateToRegion({ ...at, latitudeDelta: 0.006, longitudeDelta: 0.006 }, 400);
  };

  /** Haritalar'daki gibi: kalınan yer telefonun şu anki konumu olur. */
  const useMyLocation = async () => {
    closeList();
    // Konumun adı yapay zekâya gitmesin: kutu boşalır, yer iğneden anlaşılır.
    skipSearch.current = query !== '';
    setQuery('');
    setSearching(false);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t.locationDenied);
        return;
      }
      setShowsUser(true);
      const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      moveTo({ latitude: l.coords.latitude, longitude: l.coords.longitude });
    } catch (e) {
      console.warn('Konum alınamadı:', e);
      Alert.alert(t.myLocationFailed);
    } finally {
      setLocating(false);
    }
  };

  // Haritaya dokunma, yer adına dokunma ve iğneyi sürükleme aynı olayı taşır.
  const onMapPress = (e: { nativeEvent: { coordinate: MapLatLng } }) => {
    if (busy) return;
    if (listOpen) {
      // Liste açıkken ilk dokunuş yalnızca listeyi kapatır.
      closeList();
      return;
    }
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setPin({ lat: latitude, lng: longitude });
  };

  const choose = async (h: Hit) => {
    closeList();
    // Aynı metinse etki çalışmaz; bayrak bir sonraki gerçek aramayı yutmasın.
    skipSearch.current = h.name !== query;
    setQuery(h.name);
    let at = h.at;
    if (!at && h.id) {
      setSearching(true);
      const place = await resolvePlace(h.id);
      if (place) at = place;
      else at = await geocodeFirst([h.name, h.detail].filter(Boolean).join(', '));
      setSearching(false);
    }
    if (!at) return;
    moveTo(at);
  };

  const submit = async () => {
    Keyboard.dismiss();
    setBusy(true);
    const next = { ...profile, stayArea: area.id, stay: pin };
    setProfile(next);
    try {
      // Aramada seçilen yerin adı (yoksa boş): yapay zekâ nerede olduğunu daha iyi anlar.
      const { plan } = await planTrip(next, query.trim() || undefined);
      setPlan(plan);
      router.push('/plan');
    } catch (e) {
      console.warn('Rota hazırlanamadı:', e);
      Alert.alert(t.planFailed);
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
      busy={busy}
      onNext={submit}
      fill
    >
      <View style={styles.search}>
        <Icon name="search" size={20} color={colors.muted} />
        <TextInput
          ref={inputRef}
          value={query}
          onFocus={() => setFocused(true)}
          onChangeText={onChangeQuery}
          placeholder={t.staySearch}
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          editable={!busy && !locating}
          returnKeyType="search"
          autoCorrect={false}
          onSubmitEditing={() => results?.[0] && choose(results[0])}
        />
        {searching || locating ? (
          <ActivityIndicator color={colors.muted} />
        ) : query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.close}
            hitSlop={10}
            onPress={clearSearch}
            style={({ pressed }) => pressed && { opacity: 0.5 }}
          >
            <Icon name="close" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.mapFrame}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={{ ...INITIAL_REGION, latitude: pin.lat, longitude: pin.lng }}
          onPress={onMapPress}
          onPoiClick={onMapPress}
          onRegionChangeComplete={(r) => {
            mapCenter.current = { latitude: r.latitude, longitude: r.longitude };
          }}
          scrollEnabled={!busy}
          zoomEnabled={!busy}
          pitchEnabled={false}
          rotateEnabled={false}
          showsUserLocation={showsUser}
          showsMyLocationButton={false}
          showsPointsOfInterests={false}
          showsBuildings={false}
          toolbarEnabled={false}
        >
          <Marker
            coordinate={{ latitude: pin.lat, longitude: pin.lng }}
            anchor={{ x: 0.5, y: 1 }}
            draggable={!busy}
            onDragEnd={onMapPress}
            tracksViewChanges={false}
          >
            <View style={styles.pin}>
              <View style={styles.pinHead}>
                <View style={styles.pinDot} />
              </View>
              <View style={styles.pinStem} />
            </View>
          </Marker>
        </MapView>

        {listOpen && (
          <View style={styles.resultsArea} pointerEvents="box-none">
            <View style={styles.results}>
              <ScrollView
                style={styles.resultsScroll}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={useMyLocation}
                  style={({ pressed }) => [styles.result, styles.mine, pressed && { opacity: 0.6 }]}
                >
                  <Icon name="locate" size={18} color={colors.route} />
                  <Text style={styles.mineLabel}>{t.useMyLocation}</Text>
                </Pressable>
                {results?.length === 0 ? (
                  <Text style={[styles.empty, styles.resultLine]}>{t.noResults}</Text>
                ) : (
                  results?.map((r) => (
                    <Pressable
                      key={r.key}
                      accessibilityRole="button"
                      onPress={() => choose(r)}
                      style={({ pressed }) => [styles.result, styles.resultLine, pressed && { opacity: 0.6 }]}
                    >
                      <Text style={styles.resultName} numberOfLines={1}>
                        {r.name}
                      </Text>
                      {r.detail ? (
                        <Text style={styles.resultDetail} numberOfLines={1}>
                          {r.detail}
                        </Text>
                      ) : null}
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          </View>
        )}
      </View>

      {/* İkinci yol: konaklama işaretlemeden hazır bir semt yürüyüşü. */}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => router.push('/trip/ready')}
        style={({ pressed }) => [styles.ready, pressed && { opacity: 0.6 }]}
      >
        <Icon name="route" size={22} color={colors.ink} />
        <Text style={styles.readyText}>{t.readyLink}</Text>
        <Icon name="forward" size={18} color={colors.muted} />
      </Pressable>

      <PlanningOverlay visible={busy} />
    </StepScreen>
  );
}

const PIN = 30;

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, height: '100%', fontSize: 16, color: colors.ink },

  mapFrame: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.line,
  },
  resultsArea: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: 8 },
  results: {
    flexShrink: 1,
    borderRadius: 12,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  resultsScroll: { flexGrow: 0, borderRadius: 12 },
  result: { paddingHorizontal: 14, paddingVertical: 11, gap: 2 },
  resultLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  resultName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  resultDetail: { fontSize: 13, color: colors.muted },
  empty: { padding: 14, fontSize: 15, color: colors.muted },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mineLabel: { fontSize: 15, fontWeight: '600', color: colors.route },

  ready: { minHeight: 52, marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 12 },
  readyText: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },

  pin: { alignItems: 'center' },
  pinHead: {
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  pinDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  pinStem: { width: 3, height: 10, marginTop: -1, borderRadius: 1.5, backgroundColor: colors.ink },

});
