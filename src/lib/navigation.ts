import type { Coordinate, WalkingRoute } from '../../modules/rovia-directions';
import { Turn } from './compass';
import { bearing, distance } from './geo';
import type { LatLng } from './types';

export interface Maneuver {
  turn: Turn;
  /** Manevraya rota boyunca kalan yol (metre). */
  distance: number;
  /** Apple'ın talimatı (cihaz dilinde); rota yoksa null. */
  instruction: string | null;
  /** Aynı manevrayı tanımak için (haptik uyarı bir kez). */
  key: string;
}

const ll = (c: Coordinate): LatLng => ({ lat: c.latitude, lng: c.longitude });

/** Gelen ve giden yön farkından dönüş türü (pozitif fark: sağa). */
export function classifyTurn(inBearing: number, outBearing: number): Turn {
  const d = ((outBearing - inBearing + 540) % 360) - 180;
  const a = Math.abs(d);
  if (a < 25) return Turn.Straight;
  if (a > 165) return Turn.UTurn;
  if (d < 0) return a < 60 ? Turn.SlightLeft : a < 135 ? Turn.Left : Turn.SharpLeft;
  return a < 60 ? Turn.SlightRight : a < 135 ? Turn.Right : Turn.SharpRight;
}

function nearestIndex(line: Coordinate[], p: LatLng, from = 0): number {
  let best = from;
  let bestD = Infinity;
  for (let i = from; i < line.length; i++) {
    const d = distance(p, ll(line[i]));
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Her manevranın rota çizgisindeki köşe indeksi (sırayla ileri doğru aranır). */
export function stepIndices(route: WalkingRoute): number[] {
  const out: number[] = [];
  let from = 0;
  for (const s of route.steps) {
    from = nearestIndex(route.line, ll(s), from);
    out.push(from);
  }
  return out;
}

/**
 * Konuma göre sıradaki manevra. Rota yoksa durağa düz mesafe ve "düz git".
 * `indices`, stepIndices(route) sonucudur (her konumda yeniden hesaplanmasın diye dışarıdan).
 */
export function nextManeuver(route: WalkingRoute | null, indices: number[], pos: LatLng, stop: LatLng): Maneuver {
  const toStop = distance(pos, stop);
  if (!route) return { turn: toStop < 15 ? Turn.Arrive : Turn.Straight, distance: toStop, instruction: null, key: 'straight' };

  const { line, steps } = route;
  const near = nearestIndex(line, pos);
  for (let k = 0; k < steps.length; k++) {
    const at = indices[k];
    if (at <= near) continue;

    // Adımın noktası manevranın köşesidir, varış yeri değil: son adım düz gidiyorsa varışa,
    // yani çizginin sonuna kadar olan yol gösterilir; dönüyorsa önce dönüşün kendisi.
    const end = line.length - 1;
    const turn = at >= end ? Turn.Arrive : classifyTurn(bearing(ll(line[at - 1]), ll(line[at])), bearing(ll(line[at]), ll(line[at + 1])));
    const arriving = turn === Turn.Arrive || (k === steps.length - 1 && turn === Turn.Straight);
    const to = arriving ? end : at;

    let d = distance(pos, ll(line[Math.min(near + 1, end)]));
    for (let i = near + 1; i < to; i++) d += distance(ll(line[i]), ll(line[i + 1]));
    return { turn: arriving ? Turn.Arrive : turn, distance: d, instruction: steps[k].instruction, key: `${to}` };
  }
  return { turn: Turn.Arrive, distance: toStop, instruction: null, key: 'arrive' };
}

/** Telefondaki bant için manevra simgesi. */
export const TURN_GLYPH: Record<Turn, string> = {
  [Turn.None]: '',
  [Turn.Straight]: '↑',
  [Turn.SlightLeft]: '↖',
  [Turn.Left]: '←',
  [Turn.SharpLeft]: '↙',
  [Turn.SlightRight]: '↗',
  [Turn.Right]: '→',
  [Turn.SharpRight]: '↘',
  [Turn.UTurn]: '↶',
  [Turn.Arrive]: '◎',
};

/**
 * Yürüyüş için sokak içi navigasyon kamerası: telefondaki harita ve karta giden 3D kare aynı
 * ayarları kullanır. Eğim 72°, bakılan noktaya 100 m eğik uzaklık (yükseklik ~31 m), bakılan
 * nokta kullanıcının 25 m önünde (kullanıcı görüntünün alt üçte birinde, önündeki sokak görünür).
 */
export const NAV_CAMERA = { pitch: 72, distance: 100, ahead: 25 } as const;
