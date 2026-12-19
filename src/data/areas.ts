import { distance } from '../lib/geo';
import type { LatLng } from '../lib/types';

/** Rotanın her gün başladığı semtler (kalınan yer). Özel isim; dillere çevrilmez. */
export interface Area extends LatLng {
  id: string;
  name: string;
  /** Yakındaki bilinen mekânlar (POIS id); listede alt yazı olarak gösterilir. */
  near: string[];
}

export const AREAS: Area[] = [
  { id: 'sultanahmet', name: 'Sultanahmet', lat: 41.0067, lng: 28.9767, near: ['ayasofya', 'sultanahmet-camii'] },
  { id: 'eminonu', name: 'Eminönü', lat: 41.0169, lng: 28.9713, near: ['misir-carsisi', 'yeni-cami'] },
  { id: 'sirkeci', name: 'Sirkeci', lat: 41.0147, lng: 28.9765, near: ['sirkeci', 'gulhane'] },
  { id: 'beyazit', name: 'Beyazıt', lat: 41.0103, lng: 28.9662, near: ['kapalicarsi', 'beyazit'] },
  { id: 'galata', name: 'Galata · Karaköy', lat: 41.0247, lng: 28.9745, near: ['galata-kulesi'] },
];

/** Profildeki semti bulur; eski sürümlerin "Sultanahmet" gibi değerlerini de tanır. */
export function findArea(id: string): Area {
  const key = id.trim().toLowerCase();
  return AREAS.find((a) => a.id === key || a.name.toLowerCase() === key) ?? AREAS[0];
}

/** Haritadan seçilen noktaya en yakın semt (profilde ve eski sürümlerde semt adı olarak kalır). */
export function nearestArea(p: LatLng): Area {
  return AREAS.reduce((best, a) => (distance(p, a) < distance(p, best) ? a : best), AREAS[0]);
}
