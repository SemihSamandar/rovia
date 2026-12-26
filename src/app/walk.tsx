import * as Location from 'expo-location';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { walkingRoute, type Coordinate, type WalkingRoute } from '../../modules/rovia-directions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Button, Muted, Screen, colors } from '../components/ui';
import { routeForCard, themeForHour, toMap } from '../lib/cardMap';
import {
  CardView,
  compass,
  Haptic,
  logCompass,
  ROUTE_MAX_POINTS,
  Turn,
  type ButtonEvent,
  type CardPlace,
} from '../lib/compass';
import { findArea } from '../data/areas';
import { nextStopLine, storyFor } from '../data/narration';
import { BESIDE_M, besideStop } from '../lib/arrival';
import { bearing, destination, distance, formatDistance } from '../lib/geo';
import { offlineLeg, offlineLegNear } from '../lib/offlineRoutes';
import { nextManeuver, stepIndices } from '../lib/navigation';
import type { LatLng } from '../lib/types';
import { contentLang, contentSpeech } from '../i18n/langs';
import { narrate, stopNarration } from '../lib/narrator';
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
  const { t, plan, profile } = useApp();
  const { day } = useLocalSearchParams<{ day: string }>();
  const stops = useMemo(() => plan.find((d) => String(d.day) === day)?.stops ?? [], [plan, day]);
  const lang = contentLang(profile.lang);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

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
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  // Yanına gelinen durak ve şimdiki durağa en çok ne kadar yaklaşıldığı (lib/arrival).
  const [beside, setBeside] = useState<string | null>(null);
  const closest = useRef<{ id: string; d: number }>({ id: '', d: Infinity });
  const [compassState, setCompassState] = useState<'off' | 'on' | 'missing'>('off');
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
  // Duyurusu yapılan son durağın sırası.
  const announced = useRef(0);

  // Demo akışı: durağa yürü → DEMO_STORY_M'de anlatım başlar, yürüyüş durağa kadar sürer →
  // durakta anlatım bitene kadar bekle → sıradaki durağı duyur ve "Geç"e basılana kadar bekle.
  /** Sanal yürüyüşün çizgisi ve çizgi üzerinde gidilen yol (m); "Geç" ışınlarken buradan okur. */
  const demoWalk = useRef<DemoWalk | null>(null);
  /** Sıradaki durak duyuruldu, yürüyüşçü "Geç"i bekliyor. */
  const demoHold = useRef(false);
  /** Anlatımı biten ve yürüyüşçünün vardığı son durak. İkisi de aynı durak olunca sıradakine geçilir. */
  const storyDoneFor = useRef('');
  const atStopFor = useRef('');
  const demoAdvance = useCallback(() => {
    stopNarration();
    storyEnded();
    demoHold.current = true;
    const n = indexRef.current + 1;
    indexRef.current = n;
    setIndex(n);
  }, [storyEnded]);
  const tryDemoAdvance = useCallback(() => {
    const id = stopsRef.current[indexRef.current]?.poi.id;
    if (!demoRef.current || demoHold.current || !id) return;
    if (storyDoneFor.current === id && atStopFor.current === id) demoAdvance();
  }, [demoAdvance]);

  // Yarıda kesilen anlatım demoda baştan anlatılır: yoksa "bitti" haberi hiç gelmez ve
  // yürüyüşçü durakta sonsuza dek bekler.
  const forgetUnfinishedStory = useCallback(() => {
    const id = stopsRef.current[indexRef.current]?.poi.id;
    if (id && storyDoneFor.current !== id) toldStory.current.delete(id);
  }, []);

  // Elle "Geç". Gerçek yürüyüşte durak atlanır. Demoda akışı bir adım ilerletir: yürürken ya da
  // beklerken durağın DEMO_SKIP_M yakınına ışınlanır; anlatım sürerken anlatımı bitirir.
  const skip = useCallback(() => {
    stopNarration();
    storyEnded();
    const i = indexRef.current;
    const poi = stopsRef.current[i]?.poi;
    if (!demoRef.current || !poi) {
      indexRef.current = i + 1;
      setIndex(i + 1);
      return;
    }
    const w = demoWalk.current?.index === i ? demoWalk.current : null;
    if (toldStory.current.has(poi.id)) {
      // Anlatım başlamıştı: durağa var, sıradakini duyur ve bekle.
      if (w) {
        w.along = w.total;
        setPos(pointAt(w, w.along).pos);
      }
      demoAdvance();
      return;
    }
    demoHold.current = false;
    if (w && w.total > 0) {
      w.along = Math.max(w.along, w.total - DEMO_SKIP_M);
      setPos(pointAt(w, w.along).pos);
    } else {
      const here = latest.current.pos;
      setPos(destination(poi, here ? bearing(poi, here) : 200, DEMO_SKIP_M));
    }
  }, [storyEnded, demoAdvance]);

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

  // Telefondaki harita: düz (eğimsiz, 3B değil), konum ortada, gidiş yönü yukarı.
  // Konum saniyede bir gelir; harita aradaki yolu kare kare kayarak geçer (dur-kalk değil).
  // Apple haritasının kendi animasyonu yeni mimaride süreyi yok sayıp kısa bir kayış yapıyor.
  const cam = useRef<{ from: Cam; to: Cam; t0: number; raf: number | null } | null>(null);
  useEffect(() => {
    if (!pos) return;
    const map = mapRef.current;
    if (!map) return;
    const to: Cam = { lat: pos.lat, lng: pos.lng, heading };
    const c = cam.current;
    const set = (v: Cam) =>
      map.setCamera({
        center: { latitude: v.lat, longitude: v.lng },
        heading: v.heading,
        pitch: PHONE_PITCH,
        altitude: PHONE_ALTITUDE_M,
      });
    // İlk konum ya da ışınlanma (demo başı, "Geç"): kaydırma yok, doğrudan oraya.
    if (!c || distance(c.to, to) > CAM_JUMP_M) {
      if (c?.raf != null) cancelAnimationFrame(c.raf);
      cam.current = { from: to, to, t0: 0, raf: null };
      set(to);
      return;
    }
    const now = Date.now();
    const from = lerpCam(c.from, c.to, Math.min(1, (now - c.t0) / CAM_GLIDE_MS));
    if (c.raf != null) cancelAnimationFrame(c.raf);
    const next = { from, to, t0: now, raf: null as number | null };
    cam.current = next;
    let lastSent = 0;
    const tick = () => {
      const f = Math.min(1, (Date.now() - next.t0) / CAM_GLIDE_MS);
      // Köprüyü boğmasın: saniyede en çok ~30 kare.
      if (Date.now() - lastSent >= 33 || f === 1) {
        lastSent = Date.now();
        set(lerpCam(next.from, next.to, f));
      }
      next.raf = f < 1 ? requestAnimationFrame(tick) : null;
    };
    next.raf = requestAnimationFrame(tick);
  }, [pos, heading]);
  useEffect(
    () => () => {
      if (cam.current?.raf != null) cancelAnimationFrame(cam.current.raf);
    },
    [],
  );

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
  // Işık hep günün saatine göre: gündüz aydınlık, akşam gün batımı, gece karanlık.
  const cardTheme = useCallback(() => themeForHour(new Date().getHours()), []);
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
  // Durağa varınca anlatım bitene kadar bekler, sonra sıradaki durak duyurulur ve "Geç" beklenir.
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
    const w: DemoWalk = { index, pts, cum, total, along };
    demoWalk.current = w;
    const stopId = target?.id ?? '';
    const id = setInterval(() => {
      if (demoHold.current || pausedRef.current) return;
      if (w.along >= total) {
        // Rota kapıdan uzakta bitiyorsa (büyük yapı) varış kendiliğinden tetiklenmez: burada tetikle.
        setBeside(stopId);
        // Varıldı: anlatım bitince (ya da bitmişse) sıradaki durak duyurulur.
        atStopFor.current = stopId;
        tryDemoAdvance();
        return;
      }
      w.along = Math.min(total, w.along + DEMO_SPEED);
      const p = pointAt(w, w.along);
      setPos(p.pos);
      if (p.heading !== null) setHeading(p.heading);
    }, 1000);
    return () => {
      clearInterval(id);
      if (demoWalk.current === w) demoWalk.current = null;
    };
  }, [demo, demoLine, index, target?.id, tryDemoAdvance]);

  const toggleDemo = () => {
    demoHold.current = false;
    if (demo) {
      // Demo durunca süren anlatım ya da duyuru da sussun.
      stopNarration();
      setDemo(false);
      return;
    }
    if (!target) return;
    // Bu durak baştan: anlatımı yeniden çalar; önceki turdan kalan yakınlık bilgisi silinir
    // (yoksa 300 m uzaktan "Vardınız" yazar).
    storyDoneFor.current = '';
    atStopFor.current = '';
    toldStory.current.delete(target.id);
    closest.current = { id: '', d: Infinity };
    setBeside(null);
    setPaused(false);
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
  useEffect(() => {
    if (!target || !pos) return;
    const d = distance(pos, target);
    const before = closest.current.id === target.id ? closest.current.d : Infinity;
    closest.current = { id: target.id, d: Math.min(before, d) };
    // Demoda anlatım biraz erken başlar, yürüyüş sürerken anlatılır.
    if (besideStop(pos, target, legRoute?.line ?? null, closest.current.d) || (demo && d <= DEMO_STORY_M)) {
      setBeside(target.id);
    }
  }, [pos, target, legRoute, demo]);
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
          storyDoneFor.current = target.id;
          tryDemoAdvance();
        },
      }).then((kind) =>
        logCompass('info', `varış: ${target.name[lang]}, anlatım başladı (${kind === 'audio' ? 'kayıtlı ses' : 'cihaz sesi'})`),
      );
    }
  }, [arrived, target, lang, paused, profile.lang, stops, index, storyEnded, tryDemoAdvance]);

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
      if (demoRef.current) forgetUnfinishedStory();
    }
  }, [paused, storyEnded, forgetUnfinishedStory]);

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

  const compassOn = compassState === 'on';
  const mapH = Math.round(height * 0.46);
  // Konum, haritanın yukarıdan LOOK_AHEAD oranında: üstünde kalan kısım önündeki yol.
  // Harita ortasını boşluklar dışında kalan alanın ortasına koyar: top + (mapH - top - 24) / 2 = hereY.
  const hereY = Math.round(mapH * LOOK_AHEAD);
  const mapPadTop = 2 * hereY - mapH + 24;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        {/* Rota ekranındaki gibi: üstte tam genişlik harita. Dönüş talimatı telefonda yok, pusula gösterir. */}
        {/* Üst boşluk haritanın ortasını (konumu) aşağı iter: önündeki yol daha çok görünür.
            Alttaki 24, sayfanın haritaya binen kısmı. Eğim yok, düz. */}
        <View style={{ height: mapH }}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            mapPadding={{ top: mapPadTop, left: 0, right: 0, bottom: 24 }}
            pitchEnabled={false}
            showsBuildings={false}
            initialRegion={{ latitude: target.lat, longitude: target.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
          >
            <Polyline coordinates={route} strokeColor={ROUTE_COLOR} strokeWidth={4} />
            {stops.slice(index).map((s, i) => (
              <Marker
                key={s.poi.id}
                coordinate={{ latitude: s.poi.lat, longitude: s.poi.lng }}
                title={s.poi.name[lang]}
                pinColor={i === 0 ? colors.accent : '#8A96A3'}
              />
            ))}
          </MapView>
          {/* Konum: harita hep konuma ortalı kaydığı için nokta haritanın ortasında sabit; haritayla
              birlikte kayar, sıçramaz. Karta giden konumun aynısı, Apple'ın mavi noktası değil. */}
          {pos && (
            <View pointerEvents="none" style={[styles.hereWrap, { top: hereY - 15 }]}>
              <View style={demo ? styles.demoDot : styles.hereDot} />
            </View>
          )}
        </View>

        <View style={styles.sheet}>
          {/* Pusula ve demo: yan yana, ekranı paylaşan iki geniş düğme; simge ve yazı. */}
          <View style={styles.tools}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={compassOn ? t.compassConnected : t.connectCompass}
              onPress={compassOn ? undefined : connect}
              style={({ pressed }) => [styles.tool, compassOn && styles.toolOn, pressed && styles.pressed]}
            >
              <Text style={styles.toolIcon}>🧭</Text>
              <Text style={[styles.toolLabel, compassOn && { color: colors.ok }]} numberOfLines={2}>
                {compassOn ? t.compassConnected : t.connectCompass}
              </Text>
              {compassOn && <View style={styles.toolBadge} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={demo ? t.demoStop : t.demoWalk}
              onPress={toggleDemo}
              style={({ pressed }) => [styles.tool, demo && styles.toolActive, pressed && styles.pressed]}
            >
              <Text style={styles.toolIcon}>🚶</Text>
              <Text style={styles.toolLabel} numberOfLines={2}>
                {demo ? t.demoStop : t.demoWalk}
              </Text>
            </Pressable>
          </View>
          {compassState === 'missing' && <Muted>{t.compassMissing}</Muted>}
          {error && <Text style={{ color: colors.accent }}>{error}</Text>}

          <View style={{ gap: 2 }}>
            <Muted>
              {t.next} · {index + 1}/{stops.length}
            </Muted>
            <Text style={styles.big}>{target.sofra ? t.sponsoredFood : target.name[lang]}</Text>
            <Text style={styles.dist}>{arrived ? t.arrived : dist !== null ? formatDistance(dist) : '…'}</Text>
            {compassOn && <Muted>{t.pocketHint}</Muted>}
          </View>

          {/* Oynatıcı gibi: ortada büyük duraklat / devam, yanında geç. */}
          <View style={styles.controls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={paused ? t.resume : t.pause}
              onPress={() => setPaused((p) => !p)}
              style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            >
              <View style={styles.playBtn}>
                {paused ? (
                  <Text style={styles.playGlyph}>▶</Text>
                ) : (
                  // ❚❚ yazı tipinde kare görünüyor: iki çubuk elle.
                  <View style={styles.pauseBars}>
                    <View style={styles.pauseBar} />
                    <View style={styles.pauseBar} />
                  </View>
                )}
              </View>
              <Text style={styles.controlLabel}>{paused ? t.resume : t.pause}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.skip}
              onPress={skip}
              style={({ pressed }) => [styles.control, pressed && styles.pressed]}
            >
              <View style={styles.skipBtn}>
                <Text style={styles.skipGlyph}>▶❙</Text>
              </View>
              <Text style={styles.controlLabel}>{t.skip}</Text>
            </Pressable>
          </View>
          {target.sofra && <Button label={t.sofra} onPress={() => router.push('/sofra')} />}

          <View style={styles.lights}>
            <Text style={styles.lightsLabel} onPress={() => router.push('/map-style')}>
              {MAP_LABEL[lang]} ›
            </Text>
          </View>
        </View>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.back}
        onPress={() => router.back()}
        style={({ pressed }) => [styles.back, { top: insets.top + 8 }, pressed && styles.pressed]}
      >
        <Text style={styles.backText}>‹</Text>
      </Pressable>
    </View>
  );
}

const ROUTE_COLOR = '#1A73E8';
/** Telefon haritasının eğimi (derece): 0, düz; 3B görünmesin. */
const PHONE_PITCH = 0;
/** Telefon haritasının yüksekliği (metre): kartınkinden uzak, ileriyi görmek için. */
const PHONE_ALTITUDE_M = 260;
/** Konumun görünen haritadaki yüksekliği (üstten oran): 0.5 ortası, büyüdükçe önü daha çok görünür. */
const LOOK_AHEAD = 0.72;
type Cam = { lat: number; lng: number; heading: number };
/** Harita bir konumdan ötekine bu sürede kayar (ms): konum güncellemesi aralığı kadar. */
const CAM_GLIDE_MS = 1000;
/** Bundan uzun sıçramalarda (metre) kaymadan doğrudan gider. */
const CAM_JUMP_M = 60;
/** İki kamera arası; yön en kısa yoldan döner (350° → 10° 20° döner, 340° değil). */
function lerpCam(a: Cam, b: Cam, f: number): Cam {
  const dh = ((b.heading - a.heading + 540) % 360) - 180;
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, heading: (a.heading + dh * f + 360) % 360 };
}
/** Harita seçim düğmesinin etiketi (seçim ekranı: map-style). */
const MAP_LABEL: Record<'tr' | 'en', string> = { tr: 'Kart haritası', en: 'Card map' };
/** Demo yürüyüş hızı (m/sn); gerçek yürüyüş ~1,4. Demo biraz hızlı ki bekletmesin. */
const DEMO_SPEED = 2.5;
/** Demo, her durağa bundan uzaksan (ilk durak dahil) durağın bu kadar uzağından başlar (metre). */
const DEMO_START_M = 300;
/** Bu hızdan sonra (m/sn) yön, GPS'in gidiş yönüdür. */
const WALKING_MPS = 0.7;
/** Durunca yön bu kadar süre sonra yeniden pusulaya geçer (ms). */
const COURSE_HOLD_MS = 3000;
/** Demoda "Geç"e basınca sanal yürüyüş durağa (rota boyunca) bu kadar kala ışınlanır (metre). */
const DEMO_SKIP_M = 50;
/** Demoda anlatım durağa bu kadar kala başlar (metre); yürüyüş anlatırken durağa kadar sürer. */
const DEMO_STORY_M = 30;

/** Demo yürüyüşünün çizgisi: köşeler, başlangıçtan her köşeye uzaklık (m), toplam ve gidilen yol. */
type DemoWalk = { index: number; pts: LatLng[]; cum: number[]; total: number; along: number };
/** Çizgide başlangıçtan `along` metre ötedeki nokta ve o parçanın yönü (parça çok kısaysa yok). */
function pointAt(w: DemoWalk, along: number): { pos: LatLng; heading: number | null } {
  const { pts, cum } = w;
  let i = 1;
  while (i < pts.length - 1 && cum[i] < along) i++;
  const seg = cum[i] - cum[i - 1];
  const f = seg > 0 ? Math.min(1, (along - cum[i - 1]) / seg) : 1;
  const a = pts[i - 1];
  const b = pts[i];
  return { pos: { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f }, heading: seg > 0.5 ? bearing(a, b) : null };
}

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
  root: { flex: 1, backgroundColor: colors.bg },
  pressed: { opacity: 0.7 },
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

  sheet: {
    marginTop: -24,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 18,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tool: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 30,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
  },
  toolOn: { borderColor: colors.ok, borderWidth: 2 },
  toolActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  toolIcon: { fontSize: 26 },
  toolLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  toolBadge: {
    position: 'absolute',
    top: 6,
    left: 36,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.ok,
    borderWidth: 2,
    borderColor: '#fff',
  },

  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 36 },
  control: { alignItems: 'center', gap: 6 },
  playBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8B5A00',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  playGlyph: { fontSize: 26, color: colors.ink, marginLeft: 4 },
  pauseBars: { flexDirection: 'row', gap: 7 },
  pauseBar: { width: 8, height: 26, borderRadius: 2, backgroundColor: colors.ink },
  skipBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipGlyph: { fontSize: 22, fontWeight: '900', color: colors.ink, letterSpacing: -3 },
  controlLabel: { fontSize: 13, fontWeight: '600', color: colors.muted },

  lights: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
  lightsLabel: { fontSize: 15, fontWeight: '600', color: colors.ink, marginRight: 4 },
  big: { fontSize: 24, fontWeight: '700', color: colors.ink },
  dist: { fontSize: 36, fontWeight: '800', color: colors.accent },
  ok: { color: colors.ok, fontWeight: '600' },
  hereWrap: { position: 'absolute', left: 0, right: 0, height: 30, alignItems: 'center', justifyContent: 'center' },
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
});
