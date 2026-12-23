import { Stack, router, useCanGoBack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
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
 * kaybolur ve rota sayfası ekranı kaplar. Alt çubukta günü onaylama / yürümeye başlama.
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

          <View style={styles.stats}>
            <Stat value={String(day.stops.length)} label={t.stopsLabel} />
            <Stat value={`${walkTotal} ${t.minShort}`} label={t.walk} />
            {last && <Stat value={`${formatClock(day.stops[0].arriveAt)}–${formatClock(last.arriveAt + last.poi.visitMin)}`} label="🕘" />}
          </View>

          <Text style={[styles.offline, saved === 'ready' && { color: colors.ok }]}>{OFFLINE[saved][lang]}</Text>

          <View style={styles.timeline}>
            {day.stops.map((s, i) => (
              <View key={s.poi.id}>
                {i > 0 && (
                  <View style={styles.walkRow}>
                    <View style={styles.rail}>
                      <View style={styles.dash} />
                    </View>
                    <Text style={styles.walkText}>
                      🚶 {s.walkMin} {t.minShort} {t.walk}
                    </Text>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => focus(s.poi)}
                  style={({ pressed }) => [styles.stop, pressed && { opacity: 0.75 }]}
                >
                  <View style={styles.rail}>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{i + 1}</Text>
                    </View>
                  </View>
                  <View style={styles.stopCard}>
                    <View style={styles.stopInfo}>
                      <Text style={styles.time}>{formatClock(s.arriveAt)}</Text>
                      {/* Yemek durakları: yalnızca "Sponsorlu yemek alanı". */}
                      <Text style={styles.name} numberOfLines={2}>
                        {s.poi.sofra ? t.sponsoredFood : s.poi.name[lang]}
                      </Text>
                      {!s.poi.sofra && (
                        <Text style={styles.meta}>
                          {s.poi.visitMin} {t.minShort} {t.visit}
                        </Text>
                      )}
                      {s.poi.bookable && (
                        <View style={styles.booking}>
                          <Text style={styles.bookingText}>{t.needsBooking}</Text>
                        </View>
                      )}
                    </View>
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
        {day.approved ? (
          <Button label={t.startWalk} arrow onPress={() => router.push({ pathname: '/walk', params: { day: day.day } })} />
        ) : (
          <Button label={t.approve} onPress={() => approveDay(day.day)} />
        )}
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

type Saved = 'saving' | 'ready' | 'partial';
const OFFLINE: Record<Saved, Record<'tr' | 'en', string>> = {
  saving: { tr: 'Yollar telefona kaydediliyor…', en: 'Saving the paths to your phone…' },
  ready: { tr: '✓ Yollar telefonda, internetsiz de çalışır', en: '✓ Paths are on your phone and work offline' },
  partial: {
    tr: 'Yolların bir kısmı kaydedilemedi. İnternet varken bu ekranı yeniden aç.',
    en: 'Some paths could not be saved. Open this screen again when you are online.',
  },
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

  stats: {
    flexDirection: 'row',
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 17, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, color: colors.muted },

  timeline: { marginTop: 20 },
  rail: { width: 32, alignItems: 'center' },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 13, fontWeight: '800', color: '#fff' },
  dash: { flex: 1, width: 0, borderLeftWidth: 2, borderColor: colors.line, borderStyle: 'dashed' },
  walkRow: { flexDirection: 'row', alignItems: 'stretch', minHeight: 34 },
  walkText: { flex: 1, alignSelf: 'center', marginLeft: 10, fontSize: 13, fontWeight: '600', color: ROUTE_COLOR },

  stop: { flexDirection: 'row', alignItems: 'center' },
  stopCard: {
    flex: 1,
    marginLeft: 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
  },
  stopInfo: { padding: 12, gap: 2 },
  time: { fontSize: 13, fontWeight: '700', color: colors.accent, fontVariant: ['tabular-nums'] },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted },
  booking: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colors.accentSoft,
  },
  bookingText: { fontSize: 11, fontWeight: '600', color: colors.accent },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
});
