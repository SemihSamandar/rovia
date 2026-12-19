import { ConvexHttpClient } from 'convex/browser';
import { api } from '../../convex/_generated/api';
import { findArea } from '../data/areas';
import { POIS } from '../data/pois';
import { DEFAULT_RADIUS_KM, placesWithin } from './nearby';
import { auth } from './firebase';
import { planner, scheduleDay } from './planner';
import type { DayPlan, Poi, Profile } from './types';

const CONVEX_URL = process.env.EXPO_PUBLIC_CONVEX_URL;

/**
 * Rotayı yapay zekâya (Convex → OpenRouter) hazırlatır. Sunucuya ulaşılamazsa,
 * anahtar tanımlı değilse ya da cevap eksikse yerel planlayıcıya düşer; kullanıcı
 * her durumda seçtiği gün sayısı kadar rota görür. Rota, kalınan yerin (haritadan seçilen
 * nokta, yoksa semt merkezi) çevresindeki `radiusKm` içindeki mekânlardan kurulur.
 */
export async function planTrip(profile: Profile): Promise<{ plan: DayPlan[]; source: 'ai' | 'local' }> {
  const area = findArea(profile.stayArea);
  const start = profile.stayPoint ?? { lat: area.lat, lng: area.lng };
  const radiusKm = profile.radiusKm ?? DEFAULT_RADIUS_KM;
  try {
    const token = await auth?.currentUser?.getIdToken();
    if (!CONVEX_URL || !token) throw new Error('Convex adresi ya da oturum yok');
    const client = new ConvexHttpClient(CONVEX_URL);
    client.setAuth(token);
    const res = await client.action(api.routes.generate, {
      lang: profile.lang,
      days: profile.days,
      interests: profile.interests,
      areaId: area.id,
      start,
      radiusKm,
    });
    const byId = new Map(POIS.map((p) => [p.id, p]));
    const plan = res.days.map((d, i) => ({
      day: i + 1,
      approved: false,
      title: d.title || undefined,
      summary: d.summary || undefined,
      stops: scheduleDay(
        d.stopIds.map((id) => byId.get(id)).filter((p): p is Poi => !!p),
        start,
      ),
    }));
    return { plan, source: 'ai' };
  } catch (e) {
    console.warn('Yapay zekâ rotası alınamadı, yerel planlayıcı kullanılıyor:', e);
    return { plan: await planner.plan(profile, placesWithin(POIS, start, radiusKm), start), source: 'local' };
  }
}
