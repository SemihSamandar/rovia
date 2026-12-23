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
  { id: 'balat', name: 'Fener · Balat', lat: 41.0305, lng: 28.949, near: ['patrikhane', 'demir-kilise'] },
];

/** Bir noktaya en yakın semt (haritadan seçilen konumu adlandırmak için). */
export function nearestArea(p: LatLng): Area {
  let best = AREAS[0];
  let bestD = Infinity;
  for (const a of AREAS) {
    const d = (a.lat - p.lat) ** 2 + ((a.lng - p.lng) * Math.cos((p.lat * Math.PI) / 180)) ** 2;
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

/** Profildeki semti bulur; eski sürümlerin "Sultanahmet" gibi değerlerini de tanır. */
export function findArea(id: string): Area {
  const key = id.trim().toLowerCase();
  return AREAS.find((a) => a.id === key || a.name.toLowerCase() === key) ?? AREAS[0];
}
