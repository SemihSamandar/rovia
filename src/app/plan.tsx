import { router, useCanGoBack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Coordinate } from '../../modules/rovia-directions';
import { Icon } from '../components/Icon';
import { Pressable } from '../components/Pressable';
import { StopImage } from '../components/StopImage';
import { StopPin } from '../components/StopPin';
import { Button, Heading, IconButton, colors } from '../components/ui';
import { findArea } from '../data/areas';
import { stopPhoto } from '../data/visuals';
import { contentLang } from '../i18n/langs';
import { formatClock } from '../lib/geo';
import { dayLine, saveDay } from '../lib/offlineRoutes';
import type { DayPlan, LatLng, Poi } from '../lib/types';
import { useApp } from '../state/AppState';
import { useDevice } from '../state/Device';

const toCoord = (p: LatLng): Coordinate => ({ latitude: p.lat, longitude: p.lng });

/**
 * Önerilen rota: üstte günün yürüme yolu çizili tam genişlik harita, altında
 * kaydırılan sayfa: gün sekmeleri, başlık, durakların zaman çizelgesi
 * ve duraklar arası yürüme süreleri. Kaydırınca harita yukarı doğru küçülerek
 * kaybolur ve rota sayfası ekranı kaplar. Alt çubukta onay: Bugün ana ekran olur, Damla bağlı
 * değilse üstüne bağlantı ekranı açılır.
 */
export default function PlanScreen() {
  const { t, plan, profile, approvePlan } = useApp();
  const { status } = useDevice();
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

  const approve = () => {
    approvePlan();
    // Bugün artık en alttaki ekran: seyahat adımları yığından çıkar.
    if (router.canDismiss()) router.dismissAll();
    router.replace('/today');
    if (status !== 'on') router.push('/device/connect');
  };

  return (
    <View style={styles.root}>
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
            <Polyline key={lineKey} coordinates={line} strokeColor={colors.route} strokeWidth={4} lineCap="round" lineJoin="round" />
            <Marker coordinate={toCoord(start)} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={styles.startDot} />
            </Marker>
            {day.stops.map((s, i) => (
              <Marker key={s.poi.id} coordinate={toCoord(s.poi)} anchor={{ x: 0.5, y: 0.5 }} onPress={() => focus(s.poi)}>
                <StopPin n={i + 1} />
              </Marker>
            ))}
          </MapView>
        </Animated.View>

        <View style={[styles.sheet, styles.sheetBody, { minHeight: height - insets.top }]}>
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
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <Heading style={styles.title}>{day.title ?? `${t.day} ${day.day}`}</Heading>
          {!!day.summary && <Text style={styles.summary}>{day.summary}</Text>}

          <Text style={styles.stats}>
            {[
              `${day.stops.length} ${t.stopsLabel}`,
              `${walkTotal} ${t.minShort} ${t.walk}`,
              last && `${formatClock(day.stops[0].arriveAt)}–${formatClock(last.arriveAt + last.poi.visitMin)}`,
            ]
              .filter(Boolean)
              .join(', ')}
          </Text>

          {saved === 'partial' && <Text style={styles.offline}>{OFFLINE_PARTIAL[lang]}</Text>}

          {/* Solda haritadaki numara ve durakları bağlayan ince çizgi; aradaki yürüyüş çizginin yanında. */}
          <View style={styles.timeline}>
            {day.stops.map((s, i) => (
              <View key={s.poi.id}>
                {i > 0 && (
                  <View style={styles.walkRow}>
                    <View style={styles.rail}>
                      <View style={styles.line} />
                    </View>
                    <Icon name="walk" size={18} color={colors.muted} />
                    <Text style={styles.walkText}>
                      {s.walkMin} {t.minShort}
                    </Text>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => focus(s.poi)}
                  style={({ pressed }) => [styles.stop, pressed && { opacity: 0.6 }]}
                >
                  <View style={styles.rail}>
                    <View style={[styles.line, i === 0 && styles.lineNone]} />
                    <View style={styles.stopPin}>
                      <Text style={styles.pinText}>{i + 1}</Text>
                    </View>
                    <View style={[styles.line, i === day.stops.length - 1 && styles.lineNone]} />
                  </View>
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
                      <View style={styles.ticket}>
                        <Icon name="ticket" size={16} color={colors.accent} />
                        <Text style={styles.ticketText}>{t.needsBooking}</Text>
                      </View>
                    )}
                  </View>
                  <StopImage source={stopPhoto(s.poi.id)} category={s.poi.category} iconSize={40} style={styles.thumb} />
                </Pressable>
              </View>
            ))}
          </View>
          {!day.approved && <Text style={styles.note}>{t.planNote}</Text>}
        </View>
      </Animated.ScrollView>

      <Animated.View pointerEvents="none" style={[styles.topCover, { height: insets.top, opacity: topCover }]} />
      {canGoBack && (
        <IconButton
          name="back"
          label={t.back}
          floating
          onPress={() => router.back()}
          style={[styles.back, { top: insets.top + 8 }]}
        />
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        {day.approved ? (
          <Button label={t.openToday} onPress={() => router.dismissTo('/today')} />
        ) : (
          <Button label={t.approvePlan} onPress={approve} />
        )}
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

  back: { position: 'absolute', left: 16 },

  startDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: '#fff',
  },
  pinText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  scroll: { flex: 1 },
  topCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
  sheet: {
    marginTop: -24,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetBody: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  tabRow: { marginHorizontal: -20, marginBottom: 14, flexGrow: 0 },
  tabs: { gap: 8, paddingHorizontal: 20 },
  tab: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.muted },
  tabTextActive: { color: colors.ink, fontWeight: '700' },

  title: { fontSize: 32, lineHeight: 40 },
  summary: { marginTop: 6, fontSize: 16, lineHeight: 23, color: colors.muted },
  stats: { marginTop: 8, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] },
  note: { marginTop: 24, fontSize: 14, lineHeight: 20, color: colors.muted },

  timeline: { marginTop: 24 },
  rail: { width: 30, alignSelf: 'stretch', alignItems: 'center' },
  line: { flex: 1, width: 2, backgroundColor: colors.line },
  lineNone: { backgroundColor: 'transparent' },
  walkRow: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  walkText: { fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stopPin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopInfo: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 4 },
  time: { fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  name: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  ticketText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.accent },
  thumb: { width: 72, height: 72, borderRadius: 14 },

  footer: { paddingHorizontal: 20, paddingTop: 8, backgroundColor: colors.bg },
});
