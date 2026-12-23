import type { Coordinate } from '../../modules/rovia-directions';
import { distance } from './geo';
import type { LatLng } from './types';

/** Durağın yanında sayılmak için en çok bu kadar uzak olunur (m); GPS hatası da bunun içinde. */
export const BESIDE_M = 20;
/** Durağın noktası büyük yapıda binanın ortasıdır: rotanın bittiği yer durağa bundan yakınsa kapısı sayılır (m). */
const DOOR_M = 90;
/** Yapının yanından geçiliyor: en yakın an bundan yakındı (m) … */
const PASS_M = 35;
/** … ve o andan sonra bu kadar uzaklaşıldı (m). */
const LEAVING_M = 12;

/**
 * Durağın yanına gelindi mi: anlatım yaklaşırken değil, burada başlar.
 * `closest`: bu durağa şimdiye kadarki en yakın uzaklık (m).
 */
export function besideStop(pos: LatLng, stop: LatLng, line: Coordinate[] | null, closest: number): boolean {
  const d = distance(pos, stop);
  if (d <= BESIDE_M) return true;
  const last = line?.[line.length - 1];
  if (last) {
    const door = { lat: last.latitude, lng: last.longitude };
    if (distance(door, stop) <= DOOR_M && distance(pos, door) <= BESIDE_M) return true;
  }
  return closest <= PASS_M && d >= closest + LEAVING_M;
}
