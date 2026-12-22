import { distance, walkMinutes } from './geo';
import {
  MAX_TRIP_DAYS,
  matchesInterest,
  type DayPlan,
  type Interest,
  type LatLng,
  type Poi,
  type Profile,
  type RouteStop,
} from './types';

/**
 * Rota planlayıcı.
 *
 * "Sizin yerinize düşünür, karar vermez": planlayıcı yalnızca öneri üretir;
 * plan, kullanıcı onaylayana kadar `approved: false` kalır ve hiçbir
 * rezervasyon/ödeme yapılmaz.
 *
 * Varsayılan uygulama yerel bir sezgiseldir (ilgi + yakınlık + açılış saati +
 * yürüme süresi). Hazır bir LLM servisi `RoutePlanner` arayüzü üzerinden
 * takılabilir; sıfırdan model eğitilmez.
 */
export interface RoutePlanner {
  plan(profile: Profile, pois: Poi[], start: LatLng): Promise<DayPlan[]>;
}

const DAY_START = 9 * 60;
const DAY_END = 19 * 60;
const STOPS_PER_DAY = 5;

function score(poi: Poi, interests: Interest[]): number {
  let s = matchesInterest(poi, interests) ? 8 : 1; // seçilen kategoriler açık ara önde
  if (poi.sofra && interests.includes('food')) s += 2; // küçük esnaf kazanır
  return s;
}

function isOpen(poi: Poi, arriveAt: number): boolean {
  return arriveAt >= poi.opens && arriveAt + poi.visitMin <= poi.closes;
}

/**
 * Sırası belli duraklara saat yazar (yapay zekâ rotası için): 09:00'da
 * başlangıç noktasından yürür, kapalı mekânın açılmasını bekler.
 */
export function scheduleDay(pois: Poi[], start: LatLng): RouteStop[] {
  const stops: RouteStop[] = [];
  let here = start;
  let clock = DAY_START;
  for (const poi of pois) {
    const walk = walkMinutes(here, poi);
    const arriveAt = Math.max(clock + walk, poi.opens);
    stops.push({ poi, arriveAt, walkMin: walk });
    clock = arriveAt + poi.visitMin;
    here = poi;
  }
  return stops;
}

export class HeuristicPlanner implements RoutePlanner {
  async plan(profile: Profile, pois: Poi[], start: LatLng): Promise<DayPlan[]> {
    const remaining = new Set(pois.map((p) => p.id));
    const byId = new Map(pois.map((p) => [p.id, p]));
    const days: DayPlan[] = [];
    // Seçilen gün kadar rota (en fazla 5). Mekânlar günlere dengeli bölünür ki
    // ilk günler hepsini tüketip son günler boş kalmasın.
    const dayCount = Math.min(MAX_TRIP_DAYS, Math.max(1, Math.round(profile.days) || 1));
    const perDay = Math.min(STOPS_PER_DAY, Math.max(1, Math.ceil(pois.length / dayCount)));

    for (let day = 1; day <= dayCount; day++) {
      const stops: RouteStop[] = [];
      let here = start;
      let clock = DAY_START;
      let hadMeal = false;

      while (stops.length < perDay) {
        let best: { poi: Poi; value: number; walk: number } | null = null;

        for (const id of remaining) {
          const poi = byId.get(id)!;
          const walk = walkMinutes(here, poi);
          const arrive = clock + walk;
          if (!isOpen(poi, arrive) || arrive + poi.visitMin > DAY_END) continue;
          if (poi.sofra && hadMeal) continue;
          // Öğle saatinde sofra durağını öne çek.
          const lunchBonus = poi.sofra && arrive >= 12 * 60 && arrive <= 14 * 60 ? 2 : 0;
          const value = (score(poi, profile.interests) + lunchBonus) / (1 + distance(here, poi) / 400);
          if (!best || value > best.value) best = { poi, value, walk };
        }
        if (!best) break;

        clock += best.walk;
        stops.push({ poi: best.poi, arriveAt: clock, walkMin: best.walk });
        clock += best.poi.visitMin;
        here = best.poi;
        if (best.poi.sofra) hadMeal = true;
        remaining.delete(best.poi.id);
      }

      if (!stops.length) break; // mekân bitti (veri çok azsa)
      days.push({ day, stops, approved: false });
    }
    return days;
  }
}

export const planner: RoutePlanner = new HeuristicPlanner();
