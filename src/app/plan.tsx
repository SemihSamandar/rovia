import { Stack, router, useCanGoBack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Coordinate } from '../../modules/rovia-directions';
import { Pressable } from '../components/Pressable';
import { Button, DISPLAY_FONT, colors } from '../components/ui';
import { findArea } from '../data/areas';
import { contentLang } from '../i18n/langs';
import { formatClock } from '../lib/geo';
import { dayLine, saveDay } from '../lib/offlineRoutes';
import type { DayPlan, LatLng, Poi } from '../lib/types';
import { useApp } from '../state/AppState';

/** Anton'da Kiril ve Arap harfi yok: bu dillerde başlık sistem yazı tipinde kalır. */
const NO_DISPLAY_FONT = ['ru', 'ar'];
const ROUTE_COLOR = '#1A73E8';

const toCoord = (p: LatLng): Coordinate => ({ latitude: p.lat, longitude: p.lng });

/**
 * Önerilen rota: üstte günün yürüme yolu çizili tam genişlik harita, altında
 * kaydırılan sayfa: gün sekmeleri, başlık, durakların zaman çizelgesi
 * ve duraklar arası yürüme süreleri. Kaydırınca harita yukarı doğru küçülerek
 * kaybolur ve rota sayfası ekranı kaplar. Alt çubukta yürümeye başlama (günü de onaylar).
 */
export default function PlanScreen() {
  const { t, plan, profile, approveDay } = useApp();
  const lang = contentLang(profile.lang);
  const insets = useSafeAreaInsets();
  const canGoBack = useCanGoBack();
  const { height } = useWindowDimensions();
  const mapRef = useRef<MapView>(null);
  const [mapReady, setMapReady] = useState(false);
  const [dayNo, setDayNo] = useState(plan[0]?.day ?? 1);
  const day = plan.find((d) => d.day === dayNo) ?? plan[0];
  const dayStart = day?.start;
  const start = useMemo<LatLng>(
    () => dayStart ?? profile.stay ?? findArea(profile.stayArea),
    [dayStart, profile.stay, profile.stayArea],
  );
  const { line, saved } = useWalkingLine(day, start);
  const lineKey = `${day?.day}-${line.length}-${line[0]?.latitude}-${line[line.length - 1]?.longitude}`;
  const mapH = Math.round(height * 0.4);
  const [scrollY] = useState(() => new Animated.Value(0));
  // Harita içerikten yavaş kayar (yukarı süzülür), küçülür ve solar; aşağı çekince yerinde büyür.
  const mapStyle = {
    opacity: scrollY.interpolate({ inputRange: [0, mapH * 0.5, mapH], outputRange: [1, 0.7, 0], extrapolate: 'clamp' }),
    transform: [
      { translateY: scrollY.interpolate({ inputRange: [-200, 0, mapH], outputRange: [-200, 0, mapH * 0.55], extrapolateRight: 'clamp' }) },
      { scale: scrollY.interpolate({ inputRange: [-200, 0, mapH], outputRange: [1.4, 1, 0.8], extrapolate: 'clamp' }) },
    ],
  };
  // Sayfa durum çubuğuna dayanınca saat ve pil arkasında zemin rengi belirir.
  const topCover = scrollY.interpolate({
    inputRange: [mapH - insets.top - 30, mapH - insets.top],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  // Gün değişince ya da yol gelince haritayı tüm durakları gösterecek şekilde sığdır.
  useEffect(() => {
    if (!day || !mapReady) return;
    const points = [toCoord(start), ...day.stops.map((s) => toCoord(s.poi))];
    const id = setTimeout(
      () =>
        mapRef.current?.fitToCoordinates(points, {
          edgePadding: { top: insets.top + 70, right: 50, bottom: 60, left: 50 },
          animated: true,
        }),
      50,
    );
    return () => clearTimeout(id);
  }, [day, start, insets.top, mapReady]);

  if (!day) return null;

  const focus = (p: Poi) =>
    mapRef.current?.animateToRegion({ ...toCoord(p), latitudeDelta: 0.004, longitudeDelta: 0.004 }, 400);

  const walkTotal = day.stops.reduce((sum, s, i) => sum + (i > 0 ? s.walkMin : 0), 0);
  const last = day.stops[day.stops.length - 1];
  const displayTitle = !NO_DISPLAY_FONT.includes(profile.lang) && { fontFamily: DISPLAY_FONT, fontWeight: 'normal' as const };

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />



      <Animated.ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        <Animated.View style={[{ height: mapH + 24 }, mapStyle]}>
          <MapView
            ref={mapRef}
            onMapReady={() => setMapReady(true)}
            style={{ height: mapH + 24 }}
            initialRegion={{ latitude: start.lat, longitude: start.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
            pitchEnabled={false}
            showsPointsOfInterests={false}
            toolbarEnabled={false}
          >
            {/* Apple haritası çizginin koordinat değişikliğini her zaman çizmiyor: değişince yeniden ekle. */}
            <Polyline key={`${lineKey}-casing`} coordinates={line} strokeColor="#fff" strokeWidth={7} lineCap="round" lineJoin="round" />
            <Polyline key={lineKey} coordinates={line} strokeColor={ROUTE_COLOR} strokeWidth={4} lineCap="round" lineJoin="round" />
            <Marker coordinate={toCoord(start)} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={styles.startDot} />
            </Marker>
            {day.stops.map((s, i) => (
              <Marker key={s.poi.id} coordinate={toCoord(s.poi)} anchor={{ x: 0.5, y: 0.5 }} onPress={() => focus(s.poi)}>
                <View style={styles.pin}>
                  <Text style={styles.pinText}>{i + 1}</Text>
                </View>
              </Marker>
            ))}
          </MapView>
        </Animated.View>

        <View style={[styles.sheet, styles.sheetBody, { minHeight: height - insets.top }]}>
          <Text style={styles.kicker}>{t.planTitle}</Text>

          {plan.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={styles.tabRow}>
              {plan.map((d) => {
                const active = d.day === day.day;
                return (
                  <Pressable
                    key={d.day}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setDayNo(d.day)}
                    style={({ pressed }) => [styles.tab, active && styles.tabActive, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t.day} {d.day}
                      {d.approved ? ' ✓' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <Text style={[styles.title, displayTitle]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
            {(day.title ?? `${t.day} ${day.day}`).toLocaleUpperCase(profile.lang)}
          </Text>
          {!!day.summary && <Text style={styles.summary}>{day.summary}</Text>}

          <Text style={styles.stats}>
            {[
              `${day.stops.length} ${t.stopsLabel}`,
              `${walkTotal} ${t.minShort} ${t.walk}`,
              last && `${formatClock(day.stops[0].arriveAt)}–${formatClock(last.arriveAt + last.poi.visitMin)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>

          {saved === 'partial' && <Text style={styles.offline}>{OFFLINE_PARTIAL[lang]}</Text>}

          {/* Saat önde: iri saat, sağında haritadaki gibi numaralı durak, durağın altından
              bir sonrakine kıvrılarak inen yol; kutu yok. */}
          <View style={styles.timeline}>
            {day.stops.map((s, i) => (
              <View key={s.poi.id}>
                {i > 0 && (
                  <View style={styles.walkRow}>
                    <View style={styles.timeCol} />
                    <WalkRoad />
                    <Text style={styles.walkText}>
                      🚶 {s.walkMin} {t.minShort}
                    </Text>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => focus(s.poi)}
                  style={({ pressed }) => [styles.stop, pressed && { opacity: 0.6 }]}
                >
                  <Text style={[styles.time, displayTitle]}>{formatClock(s.arriveAt)}</Text>
                  <View style={styles.stopCol}>
                    <View style={[styles.roadStubTop, i > 0 && styles.road]} />
                    <View style={styles.stopPin}>
                      <Text style={styles.stopPinText}>{i + 1}</Text>
                    </View>
                    {i < day.stops.length - 1 && <RoadStub />}
                  </View>
                  <View style={styles.stopInfo}>
                    {/* Yemek durakları: yalnızca "Sponsorlu yemek alanı". */}
                    <Text style={styles.name} numberOfLines={2}>
                      {s.poi.sofra ? t.sponsoredFood : s.poi.name[lang]}
                      {/* Bilet gereken durak: yalnızca adın yanında bilet. */}
                      {s.poi.bookable && <Text accessibilityLabel={t.needsBooking}> 🎟️</Text>}
                    </Text>
                    {!s.poi.sofra && (
                      <Text style={styles.meta}>
                        {s.poi.visitMin} {t.minShort} {t.visit}
                      </Text>
                    )}
                  </View>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      </Animated.ScrollView>

      <Animated.View pointerEvents="none" style={[styles.topCover, { height: insets.top, opacity: topCover }]} />
      {canGoBack && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.back}
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, { top: insets.top + 8 }, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {/* Ayrı onay adımı yok: yürüyüşe başlamak günü onaylar. */}
        <Button
          label={t.startWalk}
          arrow
          onPress={() => {
            if (!day.approved) approveDay(day.day);
            router.push({ pathname: '/walk', params: { day: day.day } });
          }}
        />
      </View>
    </View>
  );
}

/** Yürüme yolu: durak adının altından bir sonrakine kıvrılarak inen gri yol, ortasında beyaz kesik çizgi. */
const ROAD_GREY = '#8F8A86';
/** Uçları dikey: üstteki ve alttaki düz yol parçalarına kırılmadan, yumuşakça bağlanır. */
const ROAD_D = 'M20 0 C 20 16, 32 20, 32 32 C 32 48, 8 48, 8 64 C 8 76, 20 80, 20 96';
function WalkRoad() {
  return (
    <Svg width={40} height={96} viewBox="0 0 40 96">
      <Path d={ROAD_D} stroke={ROAD_GREY} strokeWidth={12} fill="none" />
      <Path d={ROAD_D} stroke="#fff" strokeWidth={2} strokeDasharray="6 6" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** Durağın altından aşağı inen düz yol; boyu durak satırı kadar, çizgiler taşarsa kırpılır. */
function RoadStub() {
  return (
    <View style={[styles.road, styles.roadStub]}>
      {/* Çizgiler satırı uzatmasın: mutlak konumda, taşan kırpılır. */}
      <View style={styles.roadDashes}>
        {Array.from({ length: 12 }, (_, k) => (
          <View key={k} style={styles.roadDash} />
        ))}
      </View>
    </View>
  );
}

type Saved = 'saving' | 'ready' | 'partial';
/** Yalnızca bir şey yapılması gerektiğinde gösterilir. */
const OFFLINE_PARTIAL: Record<'tr' | 'en', string> = {
  tr: 'Yolların bir kısmı kaydedilemedi. İnternet varken bu ekranı yeniden aç.',
  en: 'Some paths could not be saved. Open this screen again when you are online.',
};

/** Sokakları izleyen yürüme yolu, telefona kaydedilerek; gelene kadar duraklar arası düz çizgi. */
function useWalkingLine(day: DayPlan | undefined, start: LatLng): { line: Coordinate[]; saved: Saved } {
  const points = useMemo(
    () => (day ? [toCoord(start), ...day.stops.map((s) => toCoord(s.poi))] : []),
    [day, start],
  );
  const key = points.map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`).join('|');
  const [route, setRoute] = useState<{ key: string; line: Coordinate[]; saved: Saved } | null>(null);

  useEffect(() => {
    if (!day) return;
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Ekran açılırken (fotoğraflar, harita, AI cevabı aynı anda yüklenirken) Apple'ın yol
    // servisi ilk isteklere cevap vermeyebiliyor: artan aralıklarla üç kez daha dene.
    const DELAYS = [1500, 4000, 8000];
    const show = async (settled: boolean) => {
      const { line, ready } = await dayLine(day, start);
      if (live) setRoute({ key, line, saved: ready ? 'ready' : settled ? 'partial' : 'saving' });
    };
    const load = async (attempt: number) => {
      const all = await saveDay(day, start);
      if (!live) return;
      const last = all || attempt >= DELAYS.length;
      await show(last);
      if (live && !last) retry = setTimeout(() => load(attempt + 1), DELAYS[attempt]);
    };
    // Önce telefonda ne varsa o, ardından eksikler.
    show(false).then(() => load(0));
    return () => {
      live = false;
      clearTimeout(retry);
    };
    // day ve start, key'e yansır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return route?.key === key ? route : { line: points, saved: 'saving' };
}

const styles = StyleSheet.create({
  offline: { marginTop: 14, fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.muted },
  root: { flex: 1, backgroundColor: colors.bg },

  back: {
    position: 'absolute',
    left: 16,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  backText: { fontSize: 30, lineHeight: 32, color: colors.ink, marginTop: -3, marginLeft: -2 },

  startDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: '#fff',
  },
  pin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.brand,
    borderWidth: 2.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinText: { fontSize: 14, fontWeight: '800', color: colors.ink },

  scroll: { flex: 1 },
  topCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  sheet: {
    marginTop: -24,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetBody: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  kicker: { fontSize: 13, fontWeight: '600', color: colors.muted, letterSpacing: 0.5 },

  tabRow: { marginHorizontal: -20, marginTop: 12 },
  tabs: { gap: 8, paddingHorizontal: 20 },
  tab: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.muted },
  tabTextActive: { color: colors.ink, fontWeight: '700' },

  title: { marginTop: 14, fontSize: 34, fontWeight: '800', color: colors.brand },
  summary: { marginTop: 6, fontSize: 15, lineHeight: 21, color: colors.muted },

  stats: { marginTop: 8, fontSize: 14, fontWeight: '600', color: colors.muted, fontVariant: ['tabular-nums'] },

  timeline: { marginTop: 22 },
  walkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walkText: { fontSize: 13, fontWeight: '600', color: '#155FC4' },
  timeCol: { width: 68 },

  stop: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  time: { width: 68, paddingVertical: 4, fontSize: 28, lineHeight: 40, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  stopInfo: { flex: 1, minWidth: 0, paddingTop: 13, paddingBottom: 6 },
  // Durak sütunu: üstte gelen yolun ucu, numaralı durak, altta bir sonrakine giden yol.
  stopCol: { width: 40, alignItems: 'center' },
  road: { width: 12, backgroundColor: ROAD_GREY },
  roadStubTop: { width: 12, height: 9 },
  roadStub: { flex: 1, overflow: 'hidden' },
  roadDashes: { position: 'absolute', top: 3, left: 0, right: 0, alignItems: 'center', gap: 6 },
  roadDash: { width: 2, height: 6, borderRadius: 1, backgroundColor: '#fff' },
  stopPin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.brand,
    borderWidth: 2.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopPinText: { fontSize: 14, fontWeight: '800', color: colors.ink },
  name: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: colors.ink },
  meta: { marginTop: 2, fontSize: 13, color: colors.muted },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
});
