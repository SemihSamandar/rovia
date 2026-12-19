import { distance } from './geo';
import type { LatLng, Poi } from './types';

/** Kalınan yer çevresinde seçilebilen rota çapları (km). */
export const RADIUS_OPTIONS = [1, 2, 3] as const;
export const DEFAULT_RADIUS_KM = 2;

/** Başlangıç noktasına kuş uçuşu `radiusKm` içindeki mekânlar. Uygulama ve Convex ortak kullanır. */
export function placesWithin(pois: Poi[], start: LatLng, radiusKm: number): Poi[] {
  return pois.filter((p) => distance(start, p) <= radiusKm * 1000);
}
