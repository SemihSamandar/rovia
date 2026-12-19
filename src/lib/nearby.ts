import { distance } from './geo';
import type { LatLng, Poi } from './types';

/** Otomatik çapın denediği adımlar (km); en dar yeterli olan seçilir. */
const RADIUS_STEPS = [0.75, 1, 1.5, 2, 3, 5];
/** Yapay zekâya seçenek kalsın diye gün başına aranan mekân sayısı. */
const PLACES_PER_DAY = 5;
export const DEFAULT_RADIUS_KM = 2;

/** Başlangıç noktasına kuş uçuşu `radiusKm` içindeki mekânlar. Uygulama ve Convex ortak kullanır. */
export function placesWithin(pois: Poi[], start: LatLng, radiusKm: number): Poi[] {
  return pois.filter((p) => distance(start, p) <= radiusKm * 1000);
}

/**
 * Rota çapını kullanıcı yerine seçer: gün sayısına yetecek kadar mekân içeren en dar çap
 * (yürüme kısa kalsın). Hiçbiri yetmezse en geniş adım.
 */
export function autoRadiusKm(pois: Poi[], start: LatLng, days: number): number {
  const want = Math.min(pois.length, Math.max(1, days) * PLACES_PER_DAY);
  return RADIUS_STEPS.find((r) => placesWithin(pois, start, r).length >= want) ?? RADIUS_STEPS[RADIUS_STEPS.length - 1];
}
