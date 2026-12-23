import AsyncStorage from '@react-native-async-storage/async-storage';
import { walkingRoute, type Coordinate, type RouteStep, type WalkingRoute } from '../../modules/rovia-directions';
import legsJson from '../data/readyLegs.json';
import { bearing, distance } from './geo';
import { classifyTurn } from './navigation';
import { Turn } from './compass';
import type { DayPlan, LatLng } from './types';

/**
 * Günün yürüme yolları telefonda: internet kesilse de sokak sokak yol tarifi sürer.
 * Her bacak (durak → sonraki durak) ayrı saklanır. Sıra: Apple'dan alınıp kaydedilen yol,
 * yoksa uygulamayla gelen çizgi (hazır semt rotaları; talimat yazısı yok, dönüşler çizgiden).
 */
const PREFIX = 'rovia-leg:';
/** Kayıtlı bacağa bundan uzaksan o yol işe yaramaz (m). */
const REACH_M = 150;
/** Bundan kısa başlangıç bacağı yok sayılır (rota ilk durakta başlıyor). */
const MIN_LEG_M = 30;

const bundled = legsJson as unknown as Record<string, [number, number][]>;

interface Point extends LatLng {
  id: string;
}

const coord = (p: LatLng): Coordinate => ({ latitude: p.lat, longitude: p.lng });
const latLng = (c: Coordinate): LatLng => ({ lat: c.latitude, lng: c.longitude });
const keyOf = (a: Point, b: Point) => `${PREFIX}${a.id}>${b.id}`;

/** Günün bacakları; ilk durağa başlangıç noktasından gidiliyorsa o da. */
export function dayLegs(day: DayPlan, start: LatLng): [Point, Point][] {
  const pts: Point[] = day.stops.map((s) => s.poi);
  if (pts[0] && distance(start, pts[0]) > MIN_LEG_M) {
    pts.unshift({ id: `start@${start.lat.toFixed(5)},${start.lng.toFixed(5)}`, lat: start.lat, lng: start.lng });
  }
  return pts.slice(1).map((b, i) => [pts[i], b]);
}

/** Çizgiden manevralar: belirgin köşeler ve varış. */
function stepsFromLine(line: Coordinate[]): RouteStep[] {
  const steps: RouteStep[] = [];
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [latLng(line[i - 1]), latLng(line[i]), latLng(line[i + 1])];
    if (classifyTurn(bearing(a, b), bearing(b, c)) !== Turn.Straight) steps.push({ ...line[i], instruction: '' });
  }
  steps.push({ ...line[line.length - 1], instruction: '' });
  return steps;
}

function bundledLeg(a: Point, b: Point): WalkingRoute | null {
  const pts = bundled[`${a.id}>${b.id}`];
  if (!pts) return null;
  // Baştaki durağa bağla; sonu yolda, yapının yanında kalır (Apple'ın yolu gibi): anlatım orada başlar.
  const line = [coord(a), ...pts.map(([latitude, longitude]) => ({ latitude, longitude }))].filter(
    (c, i, all) => i === 0 || distance(latLng(all[i - 1]), latLng(c)) > 1,
  );
  return line.length >= 2 ? { line, steps: stepsFromLine(line) } : null;
}

async function storedLeg(a: Point, b: Point): Promise<WalkingRoute | null> {
  try {
    const raw = await AsyncStorage.getItem(keyOf(a, b));
    const r = raw ? (JSON.parse(raw) as WalkingRoute) : null;
    return r && Array.isArray(r.line) && r.line.length >= 2 && Array.isArray(r.steps) ? r : null;
  } catch {
    return null;
  }
}

/** Bacağın internetsiz yolu; hiç yoksa null. */
export async function offlineLeg(a: Point, b: Point): Promise<WalkingRoute | null> {
  return (await storedLeg(a, b)) ?? bundledLeg(a, b);
}

/** Bulunduğun yere yakın geçiyorsa bacağın internetsiz yolu. */
export async function offlineLegNear(a: Point, b: Point, pos: LatLng): Promise<WalkingRoute | null> {
  const r = await offlineLeg(a, b);
  return r && r.line.some((c) => distance(pos, latLng(c)) <= REACH_M) ? r : null;
}

const inFlight = new Map<string, Promise<boolean>>();

/** Bacağı Apple'dan alıp saklar (saklıysa dokunmaz). Aynı bacak aynı anda bir kez istenir. */
function saveLeg(a: Point, b: Point): Promise<boolean> {
  const key = keyOf(a, b);
  const running = inFlight.get(key);
  if (running) return running;
  const job = (async () => {
    if (await storedLeg(a, b)) return true;
    const r = await walkingRoute([coord(a), coord(b)]);
    if (!r) return false;
    await AsyncStorage.setItem(key, JSON.stringify(r));
    return true;
  })()
    .catch(() => false)
    .finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

/** Günün bütün bacaklarını sırayla telefona kaydeder; hepsi Apple'dan alındıysa true. */
export async function saveDay(day: DayPlan, start: LatLng): Promise<boolean> {
  let all = true;
  for (const [a, b] of dayLegs(day, start)) all = (await saveLeg(a, b)) && all;
  return all;
}

/** Yeni plan yapılınca: eski gezilerin yollarını siler, yenileri arka planda kaydeder. */
export async function savePlan(plan: DayPlan[], startOf: (d: DayPlan) => LatLng): Promise<void> {
  const keep = new Set(plan.flatMap((d) => dayLegs(d, startOf(d)).map(([a, b]) => keyOf(a, b))));
  const old = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX) && !keep.has(k));
  if (old.length) await AsyncStorage.multiRemove(old);
  for (const d of plan) await saveDay(d, startOf(d));
}

/** Günün internetsiz çizgisi; eksik bacak düz çizgidir ve `ready` false olur. */
export async function dayLine(day: DayPlan, start: LatLng): Promise<{ line: Coordinate[]; ready: boolean }> {
  const line: Coordinate[] = [];
  let ready = true;
  for (const [a, b] of dayLegs(day, start)) {
    const r = await offlineLeg(a, b);
    if (!r) ready = false;
    line.push(...(r?.line ?? [coord(a), coord(b)]));
  }
  return { line, ready };
}
