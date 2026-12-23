import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { walkingRoute, type Coordinate, type WalkingRoute } from '../../modules/rovia-directions';
import { Button, Chip, Muted, Screen, colors } from '../components/ui';
import { routeForCard, themeForHour, toMap } from '../lib/cardMap';
import {
  CardView,
  compass,
  compassEvents,
  Haptic,
  Theme,
  logCompass,
  onCompassEvent,
  ROUTE_MAX_POINTS,
  Turn,
  type ButtonEvent,
  type CardPlace,
  type CompassEvent,
} from '../lib/compass';
import { findArea } from '../data/areas';
import { nextStopLine, storyFor } from '../data/narration';
import { BESIDE_M, besideStop } from '../lib/arrival';
import { bearing, destination, distance, formatDistance } from '../lib/geo';
import { offlineLeg, offlineLegNear } from '../lib/offlineRoutes';
import { NAV_CAMERA, nextManeuver, stepIndices, TURN_GLYPH } from '../lib/navigation';
import type { LatLng } from '../lib/types';
import { contentLang, contentSpeech } from '../i18n/langs';
import { isNarrating, narrate, stopNarration } from '../lib/narrator';
import { useApp } from '../state/AppState';

/**
 * 02 YÜRÜ + 03 DİNLE
 * Adım adım yürüme navigasyonu: Apple'ın rotası ve talimatları, gidiş yönüne dönen harita.
 * Pusulaya sıradaki durağa giden rotayı, konumu ve sıradaki manevrayı yollar; kart Tarihi
 * Yarımada'nın gömülü haritasından maket haritayı kendisi çizer.
 * Yapıya yaklaşınca hikâye kulaklıktan kendi dilinde başlar (arama yok, dokunma yok).
 * Anlatımlar uygulamayla birlikte gelir; internet çekmese de çalışır.
 */
export default function WalkScreen() {
  const { t, plan, profile, mapLight, setMapLight } = useApp();
  const { day } = useLocalSearchParams<{ day: string }>();
  const stops = useMemo(() => plan.find((d) => String(d.day) === day)?.stops ?? [], [plan, day]);
  const lang = contentLang(profile.lang);

  const [index, setIndex] = useState(0);
  const [pos, setPos] = useState<LatLng | null>(null);
  // Yürürken gidiş yönü, dururken telefonun pusulası; harita ve kart bu yön yukarı gelecek şekilde döner.
  const [heading, setHeading] = useState(0);
  /** Yönün en son yürüyüşten alındığı an. */
  const walkedAt = useRef(0);
  // Demo: konum ve yön gerçek sensörlerden değil, rota boyunca yürüyen sanal bir insandan gelir.
  const [demo, setDemo] = useState(false);
  const demoRef = useRef(false);
  useEffect(() => {
    demoRef.current = demo;
  }, [demo]);
  const [paused, setPaused] = useState(false);
  const [compassState, setCompassState] = useState<'off' | 'on' | 'missing'>('off');
  // Telefon–pusula olay günlüğü (demo sırasında izlemek için).
  const [showLog, setShowLog] = useState(false);
  const [events, setEvents] = useState<CompassEvent[]>(() => compassEvents());
  useEffect(() => onCompassEvent(() => setEvents(compassEvents())), []);
  const [error, setError] = useState<string | null>(null);
  const toldStory = useRef(new Set<string>());

  const target = stops[index]?.poi;
  // Günün başladığı yer: ilk durağa giden kayıtlı yolun başı (offlineRoutes ile aynı kimlik).
  const startPoint = useMemo(() => {
    const p = plan.find((d) => String(d.day) === day)?.start ?? profile.stay ?? findArea(profile.stayArea);
    return { id: `start@${p.lat.toFixed(5)},${p.lng.toFixed(5)}`, lat: p.lat, lng: p.lng };
  }, [plan, day, profile.stay, profile.stayArea]);
  // Konum ilk kez bilindiğinde karta düz çizgi rotası gidebilsin diye (her adımda değil).
  const posKnown = pos !== null;
  const dist = pos && target ? distance(pos, target) : null;
  const brg = pos && target ? bearing(pos, target) : null;
  const remaining = useMemo(() => stops.slice(index).map((s) => ({ lat: s.poi.lat, lng: s.poi.lng })), [stops, index]);
  // Sokakları izleyen rota: sıradaki durağa giden bacak (konumdan) + duraklar arası bacaklar.
  // Alınamazsa (internet yok, Android) o kısım düz çizgi kalır.
  const [firstLeg, setFirstLeg] = useState<{ index: number; route: WalkingRoute } | null>(null);
  const [restLegs, setRestLegs] = useState<{ index: number; line: Coordinate[] } | null>(null);
  // Son istek nereden ve hangi durak için yapıldı (başarısız olsa da): 60 m'den sık istek gitmesin.
  const firstLegAsked = useRef<{ index: number; from: LatLng } | null>(null);

  const route = useMemo(() => {
    const straight = (pts: LatLng[]) => pts.map((p) => ({ latitude: p.lat, longitude: p.lng }));
    const rest = restLegs?.index === index ? restLegs.line : straight(remaining);
    if (!pos || remaining.length === 0) return rest;
    // rest sıradaki duraktan başlar; o nokta zaten ilk bacağın sonu.
    const head = trimToPosition(firstLeg?.index === index ? firstLeg.route.line : null, pos, remaining[0]);
    return [...head, ...rest.slice(1)];
  }, [pos, remaining, index, firstLeg, restLegs]);

  // Sıradaki manevra (sıradaki durağa giden bacak üzerinde).
  const legRoute = firstLeg?.index === index ? firstLeg.route : null;
  const legIndices = useMemo(() => (legRoute ? stepIndices(legRoute) : []), [legRoute]);
  const maneuver = useMemo(
    () => (pos && target ? nextManeuver(legRoute, legIndices, pos, target) : null),
    [legRoute, legIndices, pos, target],
  );
  const warned = useRef(new Set<string>());
  const mapRef = useRef<MapView>(null);

  // Kare döngüsü en güncel değerleri buradan okur (her konumda yeniden kurulmasın diye).
  const latest = useRef<{ pos: LatLng | null; remaining: LatLng[]; route: Coordinate[]; heading: number }>({
    pos: null,
    remaining: [],
    route: [],
    heading: 0,
  });

  // Anlatım bitti ya da kesildi: kart yürüyüş görünümüne dönsün.
  const storyEnded = useCallback(() => {
    if (compass.connected) compass.sendStory(false).catch(() => undefined);
  }, []);
  const next = useCallback(() => {
    stopNarration();
    storyEnded();
    setIndex((i) => i + 1);
  }, [storyEnded]);

  // Kart düğmesi bağlanırken verilen işleyici sonradan güncellenmez: "Geç" güncel değerleri ref'ten okur.
  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const stopsRef = useRef(stops);
  useEffect(() => {
    stopsRef.current = stops;
  }, [stops]);
  // Demoda "Geç"ten sonra yürüyüşçü DEMO_SKIP_HOLD_MS bekler, sonra durağa yürür; yanına gelince
  // "Vardınız" ve anlatım birlikte başlar.
  const holdUntil = useRef(0);
  // Duyurusu yapılan son durağın sırası.
  const announced = useRef(0);

  // Elle "Geç": demoda sanal yürüyüş anında sıradaki durağın DEMO_SKIP_M yakınına ışınlanır,
  // anlatım birkaç saniye sonra başlar.
  const skip = useCallback(() => {
    stopNarration();
    storyEnded();
    const nextIndex = indexRef.current + 1;
    const nextPoi = stopsRef.current[nextIndex]?.poi;
    if (demoRef.current && nextPoi) {
      const here = latest.current.pos;
      const from = here ? bearing(nextPoi, here) : 200;
      setPos(destination(nextPoi, from, DEMO_SKIP_M));
      holdUntil.current = Date.now() + DEMO_SKIP_HOLD_MS;
      // "Sıradaki durağımız" duyurusu çalmasın: birkaç saniye sonra hikâye başlayacak.
      announced.current = nextIndex;
    }
    indexRef.current = nextIndex;
    setIndex(nextIndex);
  }, [storyEnded]);

  const onButton = useCallback(
    (e: ButtonEvent) => {
      if (e === 'skip') skip();
      if (e === 'confirm') next();
      if (e === 'pause') setPaused((p) => !p);
    },
    [next, skip],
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
        { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1, timeInterval: 1000 },
        (l) => {
          if (demoRef.current) return;
          setPos({ lat: l.coords.latitude, lng: l.coords.longitude });
          // Yürürken yön gidilen yöndür: telefon cepte de olsa doğru. Dururken pusula söyler.
          const { heading: course, speed } = l.coords;
          if (course !== null && course >= 0 && speed !== null && speed >= WALKING_MPS) {
            walkedAt.current = Date.now();
            setHeading(course);
          }
        },
      );
    })();
    return () => sub?.remove();
  }, [t.locationDenied]);

  // Pusula: 3°'den küçük oynamalar yok sayılır (harita ve BLE gereksiz yere çalışmasın).
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let live = true;
    let last = -1000;
    Location.watchHeadingAsync((h) => {
      if (demoRef.current || Date.now() - walkedAt.current < COURSE_HOLD_MS) return;
      const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      const diff = Math.abs(((deg - last + 540) % 360) - 180);
      if (diff >= 3) {
        last = deg;
        setHeading(deg);
      }
    })
      .then((s) => {
        if (live) sub = s;
        else s.remove();
      })
      .catch(() => undefined);
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);

  // Telefondaki harita: navigasyon kamerası (konum ortada, yön yukarı, eğik).
  useEffect(() => {
    if (!pos) return;
    // Karttaki kareyle aynı kamera: bakılan nokta önde, yükseklik = eğik uzaklık × cos(eğim).
    const look = destination(pos, heading, NAV_CAMERA.ahead);
    mapRef.current?.animateCamera(
      {
        center: { latitude: look.lat, longitude: look.lng },
        heading,
        pitch: NAV_CAMERA.pitch,
        altitude: NAV_CAMERA.distance * Math.cos((NAV_CAMERA.pitch * Math.PI) / 180),
      },
      { duration: 400 },
    );
  }, [pos, heading]);

  // Kart bağlanınca yürüyüş çerçevesiyle başlar; sonrası karttaki BOOT düğmesinde.
  useEffect(() => {
    if (compassState === 'on' && compass.connected) compass.sendView(CardView.Walk).catch(() => undefined);
  }, [compassState]);
  // Günün durakları ve öteki günlerin önerileri: kart hepsini adı ve simgesiyle gösterir.
  const cardPlaces = useMemo<CardPlace[]>(() => {
    const today = new Set(stops.map((s) => s.poi.id));
    const rest = plan.flatMap((d) => d.stops).filter((s) => !today.has(s.poi.id));
    return [...stops, ...rest].map((s) => ({
      at: toMap(s.poi),
      kind: s.poi.category,
      name: s.poi.name[lang],
      stop: today.has(s.poi.id),
    }));
  }, [stops, plan, lang]);
  useEffect(() => {
    if (compassState === 'on' && compass.connected) compass.sendPlaces(cardPlaces).catch(() => undefined);
  }, [compassState, cardPlaces]);
  // Işık: harita seçim ekranından gündüz ya da gece; "otomatik"te günün saatine göre.
  const cardTheme = useCallback(
    () => (mapLight === 'day' ? Theme.Day : mapLight === 'night' ? Theme.Night : themeForHour(new Date().getHours())),
    [mapLight],
  );
  useEffect(() => {
    if (compassState === 'on' && compass.connected) compass.sendTheme(cardTheme()).catch(() => undefined);
  }, [compassState, cardTheme]);

  // Karta yön ve manevra
  const headingDeg = Math.round(heading);
  useEffect(() => {
    if (compassState === 'on' && compass.connected) compass.sendHeading(headingDeg).catch(() => undefined);
  }, [compassState, headingDeg]);

  const guideTurn = maneuver?.turn ?? Turn.None;
  const guideDist = maneuver ? Math.round(maneuver.distance / 5) * 5 : 0;
  useEffect(() => {
    if (compassState === 'on' && compass.connected) compass.sendGuide(guideTurn, guideDist).catch(() => undefined);
  }, [compassState, guideTurn, guideDist]);

  // Dönüşe 20 m kala kartta bir kez uyarı halkası.
  useEffect(() => {
    if (!maneuver || maneuver.distance > 20 || !compass.connected) return;
    const left = [Turn.SlightLeft, Turn.Left, Turn.SharpLeft, Turn.UTurn].includes(maneuver.turn);
    const right = [Turn.SlightRight, Turn.Right, Turn.SharpRight].includes(maneuver.turn);
    if ((!left && !right) || warned.current.has(maneuver.key)) return;
    warned.current.add(maneuver.key);
    compass.vibrate(left ? Haptic.TurnLeft : Haptic.TurnRight).catch(() => undefined);
  }, [maneuver]);

  // Pusulaya yön/mesafe gönder (bağlanınca da: kullanıcı dururken değer değişmeyebilir)
  useEffect(() => {
    if (compassState === 'on' && compass.connected && brg !== null && dist !== null) {
      compass.sendNav(brg, dist).catch(() => undefined);
    }
  }, [compassState, brg, dist]);

  // Duraklar arası bacaklar: yalnızca durak değişince.
  useEffect(() => {
    if (remaining.length < 2) return;
    let live = true;
    (async () => {
      const online = await walkingRoute(remaining.map((p) => ({ latitude: p.lat, longitude: p.lng })));
      if (online) return online.line;
      // İnternet yok: telefondaki bacaklar; biri eksikse orası düz çizgi.
      const line: Coordinate[] = [];
      const left = stops.slice(index).map((s) => s.poi);
      for (let i = 1; i < left.length; i++) {
        const leg = await offlineLeg(left[i - 1], left[i]);
        line.push(...(leg?.line ?? [left[i - 1], left[i]].map((p) => ({ latitude: p.lat, longitude: p.lng }))));
      }
      return line;
    })().then((line) => {
      if (live) setRestLegs({ index, line });
    });
    return () => {
      live = false;
    };
  }, [index, remaining, stops]);

  // Sıradaki durağa giden bacak: durak değişince ya da 60 m yürüyünce yeniden.
  useEffect(() => {
    if (!pos || remaining.length === 0) return;
    const asked = firstLegAsked.current;
    // Demoda rota durak başına bir kez alınır (sanal yürüyüş o çizgiyi izler).
    if (asked && asked.index === index && (demo || distance(asked.from, pos) < 60)) return;
    // Yeni konum gelince iptal edilmez (GPS saniyede bir gelir); yalnız daha yeni istek geçersiz kılar.
    const ask = { index, from: pos };
    firstLegAsked.current = ask;
    const next = remaining[0];
    const from = stops[index - 1]?.poi ?? startPoint;
    // Önceki duraktan buraya telefonda kayıtlı yol, yakınından geçiyorsan. Eldeki yolu bozmaz.
    const applySaved = async () => {
      const saved = target ? await offlineLegNear(from, target, pos) : null;
      if (!saved || firstLegAsked.current !== ask) return;
      setFirstLeg((cur) => (cur?.index === index ? cur : { index, route: saved }));
    };
    // Gerçek yürüyüşte kayıtlı yol hemen görünür, internet varsa Apple'ınki yerine geçer.
    // Demoda sanal yürüyüş çizgiyi izler: çizgi ortada değişmesin, yalnız internet yoksa.
    if (!demo) applySaved().catch(() => undefined);
    walkingRoute([
      { latitude: pos.lat, longitude: pos.lng },
      { latitude: next.lat, longitude: next.lng },
    ]).then((r) => {
      if (firstLegAsked.current !== ask) return;
      if (r) {
        warned.current.clear();
        setFirstLeg({ index, route: r });
      } else if (demo) applySaved().catch(() => undefined);
    });
  }, [pos, index, remaining, demo, stops, target, startPoint]);

  // Demo yürüyüşü: saniyede bir, rota boyunca DEMO_SPEED m ilerler; yön bulunduğu parçanın yönü.
  // Durağa varınca anlatım bitene kadar bekler, sonra sıradaki durağa geçer.
  const demoLine = useMemo<Coordinate[] | null>(
    () =>
      legRoute?.line ??
      (pos && target
        ? [
            { latitude: pos.lat, longitude: pos.lng },
            { latitude: target.lat, longitude: target.lng },
          ]
        : null),
    // Konum her adımda değişir; düz çizgi yalnızca rota gelene kadar ve durak değişince kurulur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [legRoute, target, demo],
  );
  useEffect(() => {
    if (!demo || !demoLine || demoLine.length < 2) return;
    const pts = demoLine.map((c) => ({ lat: c.latitude, lng: c.longitude }));
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + distance(pts[i - 1], pts[i]));
    const total = cum[cum.length - 1];
    // Yeni çizgide kaldığın yerden devam: bulunduğun noktaya en yakın köşe.
    const here = latest.current.pos;
    let along = 0;
    if (here) {
      let best = Infinity;
      pts.forEach((p, i) => {
        const d = distance(here, p);
        if (d < best) {
          best = d;
          along = cum[i];
        }
      });
    }
    // Duraklar arasını yürüyerek bekletme: durağa DEMO_START_M'den uzaksan oraya atla.
    along = Math.max(along, total - DEMO_START_M);
    let waited = 0;
    const id = setInterval(() => {
      if (along >= total) {
        // Varıldı: anlatım sürüyorsa bekle, bittikten 3 sn sonra sıradaki durak.
        isNarrating().then((speaking) => {
          waited = speaking ? 0 : waited + 1;
          if (waited === 3) next();
        });
        return;
      }
      if (Date.now() < holdUntil.current) return;
      along = Math.min(total, along + DEMO_SPEED);
      let i = 1;
      while (i < pts.length - 1 && cum[i] < along) i++;
      const seg = cum[i] - cum[i - 1];
      const f = seg > 0 ? (along - cum[i - 1]) / seg : 1;
      const a = pts[i - 1];
      const b = pts[i];
      setPos({ lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f });
      if (seg > 0.5) setHeading(bearing(a, b));
    }, 1000);
    return () => clearInterval(id);
  }, [demo, demoLine, next, index]);

  const toggleDemo = () => {
    if (demo) {
      // Demo durunca süren anlatım ya da duyuru da sussun.
      stopNarration();
      setDemo(false);
      return;
    }
    if (!target) return;
    // Durağa uzaksan (ya da konum yoksa) yürüyüş durağın 300 m uzağından başlar.
    const here = pos && distance(pos, target) <= DEMO_START_M ? pos : null;
    if (!here) {
      const from = pos ? bearing(target, pos) : 200;
      setPos(destination(target, from, DEMO_START_M));
    }
    firstLegAsked.current = null;
    setDemo(true);
  };

  useEffect(() => {
    latest.current = { pos, remaining, route, heading };
  }, [pos, remaining, route, heading]);

  // Kart sahneyi gömülü Tarihi Yarımada haritasından kendisi çizer: ona yalnızca
  // sıradaki durağa giden rotayı, konumu ve renk temasını yolla. Rota gelene kadar düz çizgi.
  const cardLine = legRoute?.line ?? null;
  useEffect(() => {
    if (compassState !== 'on' || !target) return;
    const p = latest.current.pos;
    const line =
      cardLine ??
      (p
        ? [
            { latitude: p.lat, longitude: p.lng },
            { latitude: target.lat, longitude: target.lng },
          ]
        : null);
    if (!line) return;
    compass
      .sendTheme(cardTheme())
      .then(() => compass.sendRoute(routeForCard(line, ROUTE_MAX_POINTS), toMap(target)))
      .catch(() => undefined);
  }, [compassState, cardLine, target, posKnown, cardTheme]);

  useEffect(() => {
    if (compassState === 'on' && pos && compass.connected) compass.sendPose(toMap(pos)).catch(() => undefined);
  }, [compassState, pos]);

  // Hikâye: durağa yaklaşırken değil, yanına gelince (lib/arrival).
  const [beside, setBeside] = useState<string | null>(null);
  const closest = useRef<{ id: string; d: number }>({ id: '', d: Infinity });
  useEffect(() => {
    if (!target || !pos) return;
    const d = distance(pos, target);
    const before = closest.current.id === target.id ? closest.current.d : Infinity;
    closest.current = { id: target.id, d: Math.min(before, d) };
    if (besideStop(pos, target, legRoute?.line ?? null, closest.current.d)) setBeside(target.id);
  }, [pos, target, legRoute]);
  const arrived = !!target && beside === target.id;
  useEffect(() => {
    if (!target || paused) return;
    if (arrived && !toldStory.current.has(target.id)) {
      toldStory.current.add(target.id);
      if (compass.connected) compass.vibrate(Haptic.Arrived).catch(() => undefined);
      // Mevsimlik, samimi anlatım; yapının sağda mı solda mı kaldığı yürüme yönüne göre.
      // Rota hazırlanırken indirilen ses (OpenRouter ses modeli) varsa o çalar; yoksa cihaz sesi.
      const text = storyFor(target, lang, { from: latest.current.pos, walkHeading: latest.current.heading });
      // Anlatım boyunca kart durağı yakından gösterir.
      if (compass.connected) compass.sendStory(true).catch(() => undefined);
      narrate({
        audio: stops[index]?.audio,
        text,
        language: contentSpeech(profile.lang),
        onDone: () => {
          logCompass('info', `anlatım bitti: ${target.name[lang]}`);
          storyEnded();
        },
      }).then((kind) =>
        logCompass('info', `varış: ${target.name[lang]}, anlatım başladı (${kind === 'audio' ? 'kayıtlı ses' : 'cihaz sesi'})`),
      );
    }
  }, [arrived, target, lang, paused, profile.lang, stops, index, storyEnded]);

  // Sıradaki durağa geçince kısa duyuru: "Sıradaki durağımız …" (ilk durakta değil).
  useEffect(() => {
    if (index === 0 || !target || paused || announced.current === index) return;
    announced.current = index;
    const here = latest.current.pos;
    const d = here ? distance(here, target) : null;
    // Zaten durağın yanındaysan hikâye hemen başlayacak; duyuru onu kesmesin.
    if (d !== null && d <= BESIDE_M) return;
    // Süre plandaki yürüme süresi (rota ekranında görünenle aynı).
    const text = nextStopLine(target, lang, { last: index === stops.length - 1, walkMin: stops[index]?.walkMin });
    narrate({ audio: stops[index]?.announce, text, language: contentSpeech(profile.lang) }).then(() =>
      logCompass('info', `sıradaki durak duyuruldu: ${target.name[lang]}`),
    );
  }, [index, target, paused, lang, profile.lang, stops]);

  useEffect(() => {
    if (paused) {
      stopNarration();
      storyEnded();
    }
  }, [paused, storyEnded]);

  useEffect(() => () => stopNarration(), []);

  const connect = async () => {
    try {
      // Kart kapanır ya da yeniden başlarsa "bağla" düğmesi geri gelsin.
      await compass.connect(onButton, () => setCompassState('off'));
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

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Demo düğmesi üstte: ilk bakışta görünsün. */}
      <View style={styles.row}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {compassState === 'on' ? (
            <Text style={styles.ok}>● {t.compassConnected}</Text>
          ) : (
            <Button label={t.connectCompass} onPress={connect} variant="ghost" />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Button label={demo ? t.demoStop : t.demoWalk} onPress={toggleDemo} variant={demo ? 'primary' : 'ghost'} />
        </View>
      </View>
      {compassState === 'missing' && <Muted>{t.compassMissing}</Muted>}
      <View style={styles.lights}>
        <Text style={styles.lightsLabel} onPress={() => router.push('/map-style')}>
          {MAP_LABEL[lang]} ›
        </Text>
        {(['auto', 'day', 'night'] as const).map((l) => (
          <Chip key={l} label={LIGHT_LABEL[l][lang]} active={mapLight === l} onPress={() => setMapLight(l)} />
        ))}
      </View>
      {error && <Text style={{ color: colors.accent }}>{error}</Text>}

      {maneuver && (
        <View style={styles.guide}>
          <Text style={styles.guideGlyph}>{TURN_GLYPH[maneuver.turn]}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.guideDist}>{formatDistance(maneuver.distance)}</Text>
            {maneuver.instruction ? (
              <Text style={styles.guideText} numberOfLines={2}>
                {maneuver.instruction}
              </Text>
            ) : null}
          </View>
        </View>
      )}

      <MapView
        ref={mapRef}
        style={styles.map}
        pitchEnabled
        initialRegion={{ latitude: target.lat, longitude: target.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
      >
        <Polyline coordinates={route} strokeColor={ROUTE_COLOR} strokeWidth={4} />
        {/* Karta giden konumun aynısı: Apple'ın kendi mavi noktası değil, iki ekran aynı yeri göstersin. */}
        {pos && (
          <Marker coordinate={{ latitude: pos.lat, longitude: pos.lng }} anchor={{ x: 0.5, y: 0.5 }} flat>
            <View style={demo ? styles.demoDot : styles.hereDot} />
          </Marker>
        )}
        {stops.slice(index).map((s, i) => (
          <Marker
            key={s.poi.id}
            coordinate={{ latitude: s.poi.lat, longitude: s.poi.lng }}
            title={s.poi.name[lang]}
            pinColor={i === 0 ? colors.accent : '#8A96A3'}
          />
        ))}
      </MapView>


      <Muted>
        {t.next} · {index + 1}/{stops.length}
      </Muted>
      <Text style={styles.big}>
        {target.sofra ? t.sponsoredFood : target.name[lang]}
      </Text>
      <Text style={styles.dist}>{arrived ? t.arrived : dist !== null ? formatDistance(dist) : '…'}</Text>
      {compassState === 'on' && <Muted>{t.pocketHint}</Muted>}

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button label={paused ? t.resume : t.pause} onPress={() => setPaused((p) => !p)} variant="ghost" />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t.skip} onPress={skip} variant="ghost" />
        </View>
      </View>
      {target.sofra && <Button label={t.sofra} onPress={() => router.push('/sofra')} />}

      <Button
        label={(showLog ? '▾ ' : '▸ ') + (lang === 'tr' ? 'Pusula günlüğü' : 'Compass log') + ` (${events.length})`}
        onPress={() => setShowLog((v) => !v)}
        variant="ghost"
      />
      {showLog && (
        <View style={styles.log}>
          {events.length === 0 && <Text style={styles.logLine}>—</Text>}
          {events
            .slice(-30)
            .reverse()
            .map((e, i) => (
              <Text key={`${e.at}-${i}`} style={[styles.logLine, e.dir === 'rx' && styles.logRx, e.dir === 'info' && styles.logInfo]}>
                {new Date(e.at).toLocaleTimeString().slice(0, 8)} {e.dir === 'tx' ? '→' : e.dir === 'rx' ? '←' : '•'} {e.text}
              </Text>
            ))}
        </View>
      )}
      </ScrollView>
    </Screen>
  );
}

const ROUTE_COLOR = '#1A73E8';
/** Harita seçim düğmesinin etiketi (seçim ekranı: map-style). */
const MAP_LABEL: Record<'tr' | 'en', string> = { tr: 'Kart haritası', en: 'Card map' };
const LIGHT_LABEL: Record<'auto' | 'day' | 'night', Record<'tr' | 'en', string>> = {
  auto: { tr: 'Otomatik', en: 'Auto' },
  day: { tr: 'Gündüz', en: 'Day' },
  night: { tr: 'Gece', en: 'Night' },
};
/** Demo yürüyüş hızı (m/sn); gerçek yürüyüş ~1,4. Demo biraz hızlı ki bekletmesin. */
const DEMO_SPEED = 2.5;
/** Demo, her durağa bundan uzaksan (ilk durak dahil) durağın bu kadar uzağından başlar (metre). */
const DEMO_START_M = 300;
/** Bu hızdan sonra (m/sn) yön, GPS'in gidiş yönüdür. */
const WALKING_MPS = 0.7;
/** Durunca yön bu kadar süre sonra yeniden pusulaya geçer (ms). */
const COURSE_HOLD_MS = 3000;
/**
 * Demoda elle "Geç"e basınca sanal yürüyüş sıradaki durağın bu kadar uzağına ışınlanır (metre).
 * BESIDE_M'den biraz fazla: "Vardınız" hemen değil, birkaç adım sonra gelsin.
 */
const DEMO_SKIP_M = BESIDE_M + 5;
/** Demoda "Geç"ten sonra yürüyüşçü bu kadar bekler, sonra yürür (ms); 5 m de ~2 sn: toplam ~4 sn. */
const DEMO_SKIP_HOLD_MS = 2000;

/**
 * Rotanın geride kalan kısmını at: konuma en yakın köşeden sonrasını al, başa konumu koy.
 * Rota yoksa konumdan durağa düz çizgi.
 */
function trimToPosition(line: Coordinate[] | null, pos: LatLng, stop: LatLng): Coordinate[] {
  const here = { latitude: pos.lat, longitude: pos.lng };
  if (!line || line.length < 2) return [here, { latitude: stop.lat, longitude: stop.lng }];
  let best = 0;
  let bestD = Infinity;
  line.forEach((c, i) => {
    const d = distance(pos, { lat: c.latitude, lng: c.longitude });
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return [here, ...line.slice(best + 1)];
}

const styles = StyleSheet.create({
  lights: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  lightsLabel: { fontSize: 15, fontWeight: '600', color: colors.ink, marginRight: 4 },
  scroll: { gap: 14, paddingBottom: 32 },
  map: { height: 300, borderRadius: 18, marginBottom: 10 },
  guide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1F2328',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 10,
    marginBottom: 8,
  },
  guideGlyph: { fontSize: 40, color: '#fff', width: 44, textAlign: 'center' },
  guideDist: { fontSize: 24, fontWeight: '800', color: '#fff' },
  guideText: { fontSize: 15, color: '#D0D7DE' },
  big: { fontSize: 24, fontWeight: '700', color: colors.ink },
  dist: { fontSize: 36, fontWeight: '800', color: colors.accent },
  ok: { color: colors.ok, fontWeight: '600' },
  hereDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ROUTE_COLOR,
    borderWidth: 3,
    borderColor: '#fff',
  },
  demoDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: ROUTE_COLOR,
    borderWidth: 3,
    borderColor: '#fff',
  },
  row: { flexDirection: 'row', gap: 10 },
  log: { backgroundColor: '#10141A', borderRadius: 12, padding: 10, gap: 2 },
  logLine: { color: '#9FD3FF', fontSize: 12, fontFamily: 'Menlo' },
  logRx: { color: '#FFD58A' },
  logInfo: { color: '#9BE59B' },
});
