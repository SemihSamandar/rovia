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

/** Yemek durağı günün kaçıncı durağı (0'dan): hep üçüncü. */
const FOOD_SLOT = 2;
/** Eklenen durak (yemek ya da çıkan yemeğin yerine gezilecek yer) en fazla bu uzaklıkta (metre). */
const FOOD_REACH_M = 1500;

/**
 * Yemek durağının yeri: kullanıcı yemeği seçtiyse her günün tam bir yemek durağı olur ve o
 * hep üçüncü durak; günde yoksa havuzdan ikinci durağa en yakın sofra durağı eklenir.
 * Yemeği seçmediyse yemek durağı rotaya hiç girmez; yerine yakındaki, ilgi alanına uyan bir
 * gezilecek yer girer, gün kısalmaz. Saatler yeni sıraya göre yeniden yazılır.
 * Hangi planlayıcı (yapay zekâ, yerel, hazır semt) dizmiş olursa olsun en son bu çalışır.
 */
export function placeFood(plan: DayPlan[], interests: readonly Interest[], pool: readonly Poi[], start: LatLng): DayPlan[] {
  const wantsFood = interests.includes('food');
  const used = new Set(plan.flatMap((d) => d.stops.map((s) => s.poi.id)));
  const days = plan.map((d) => {
    const pois = d.stops.map((s) => s.poi);
    const rest = pois.filter((p) => !p.sofra);
    if (wantsFood) {
      let food = pois.find((p) => p.sofra);
      if (!food) {
        const near = rest[Math.min(FOOD_SLOT, rest.length) - 1] ?? d.start ?? start;
        food = pool
          .filter((p) => p.sofra && !used.has(p.id) && distance(near, p) <= FOOD_REACH_M)
          .sort((a, b) => distance(near, a) - distance(near, b))[0];
        // Gün uzamasın: dolu günde yemeğe yer açmak için son durak çıkar.
        if (food) {
          used.add(food.id);
          if (rest.length >= STOPS_PER_DAY) rest.pop();
        }
      }
      if (food) rest.splice(Math.min(FOOD_SLOT, rest.length), 0, food);
    }
    // Çıkan yemek durağının yerine gezilecek bir yer: gün yine aynı sayıda (genelde 5) durak.
    while (rest.length < pois.length) {
      const last = rest[rest.length - 1] ?? d.start ?? start;
      const extra = pool
        .filter((p) => !p.sofra && !used.has(p.id) && distance(last, p) <= FOOD_REACH_M)
        .sort(
          (a, b) =>
            Number(matchesInterest(b, interests)) - Number(matchesInterest(a, interests)) ||
            distance(last, a) - distance(last, b),
        )[0];
      if (!extra) break;
      used.add(extra.id);
      rest.push(extra);
    }
    const same = rest.length === pois.length && rest.every((p, i) => p.id === pois[i].id);
    return same ? d : { ...d, stops: scheduleDay(rest, d.start ?? start) };
  });
  // Yalnız yemek durağı olan gün boş kalırsa düşer; günler yeniden numaralanır.
  return days.filter((d) => d.stops.length > 0).map((d, i) => (d.day === i + 1 ? d : { ...d, day: i + 1 }));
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
