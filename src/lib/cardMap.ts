import type { Coordinate } from '../../modules/rovia-directions';
import { Theme, type MapPoint } from './compass';
import type { LatLng } from './types';

/**
 * Pusula kartına gömülü Tarihi Yarımada haritasının düzlemi. Firmware'deki haritayı üreten
 * araçla (firmware/rovia-compass/tools/make_map.py: LAT0, LNG0) birebir aynı olmalı.
 */
const MAP_LAT0 = 41.011;
const MAP_LNG0 = 28.9675;
const M_PER_DEG = 111320;
const KX = M_PER_DEG * Math.cos((MAP_LAT0 * Math.PI) / 180);

export function toMap(p: LatLng): MapPoint {
  return { x: (p.lng - MAP_LNG0) * KX, z: (p.lat - MAP_LAT0) * M_PER_DEG };
}

/**
 * Karta gidecek rota: art arda 1,5 m'den yakın noktalar atılır, yine de çoksa eşit aralıkla
 * seyreltilir (ilk ve son nokta korunur).
 */
export function routeForCard(line: Coordinate[], max: number): MapPoint[] {
  const pts: MapPoint[] = [];
  for (const c of line) {
    const p = toMap({ lat: c.latitude, lng: c.longitude });
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= 1.5) pts.push(p);
  }
  if (pts.length <= max) return pts;
  const out: MapPoint[] = [];
  for (let i = 0; i < max - 1; i++) out.push(pts[Math.floor((i * (pts.length - 1)) / (max - 1))]);
  out.push(pts[pts.length - 1]);
  return out;
}

/** Günün saatine göre kart teması. */
export function themeForHour(hour: number): Theme {
  if (hour >= 8 && hour < 17) return Theme.Day;
  if ((hour >= 17 && hour < 20) || (hour >= 6 && hour < 8)) return Theme.Dusk;
  return Theme.Night;
}
