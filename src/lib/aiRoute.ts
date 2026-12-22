import { api } from '../../convex/_generated/api';
import { findArea } from '../data/areas';
import { POIS } from '../data/pois';
import { convexClient } from './convexClient';
import { discoverPlaces, nearCurated } from './discover';
import { prepareAnnouncements, prepareDiscoveredNarration, prepareNarration, pruneNarration } from './narrationAudio';
import { planner, scheduleDay } from './planner';
import type { DayPlan, Poi, Profile } from './types';

/**
 * Rotayı hazırlar. İstanbul'un elle yazılmış duraklarının kapsadığı yerde: önce duraklar
 * (yapay zekâ, olmazsa yerel planlayıcı), ardından her durağın seslendirilmiş anlatımı.
 * Başka her yerde: yapay zekâ yakındaki gerçek gezilecek yerleri bulur, konumları Apple
 * Haritalar'da doğrulanır, günleri yerel planlayıcı dizer; anlatımı yapay zekâ yazar ve
 * hemen seslendirilir. Kullanıcı yola çıktığında her şey telefonda hazırdır. Ses
 * alınamazsa plan yine döner; o duraklarda cihazın sesi okur.
 *
 * `label`: haritada seçilen yerin adı (yapay zekâya bağlam). Hazır listesi olmayan yerde
 * yer bulunamazsa hata fırlatır.
 */
export async function planTrip(profile: Profile, label?: string): Promise<{ plan: DayPlan[]; source: 'ai' | 'local' }> {
  const start = profile.stay ?? findArea(profile.stayArea);
  if (!nearCurated(start)) {
    const pois = await discoverPlaces(profile, start, label);
    const plan = await planner.plan(profile, pois, start);
    let voiced = plan;
    try {
      voiced = await prepareDiscoveredNarration(plan, profile);
    } catch (e) {
      console.warn('Anlatım hazırlanamadı, kısa özetler cihaz sesiyle okunacak:', e);
    }
    return { plan: await withAnnouncements(voiced, profile), source: 'ai' };
  }

  const { plan, source } = await planStops(profile);
  let voiced = plan;
  try {
    voiced = await prepareNarration(plan, profile);
  } catch (e) {
    console.warn('Seslendirilmiş anlatım hazırlanamadı, cihaz sesi kullanılacak:', e);
  }
  return { plan: await withAnnouncements(voiced, profile), source };
}

/** Duyuruları ekler (olmazsa cihaz sesi okur) ve eski rotaların seslerini temizler. */
async function withAnnouncements(plan: DayPlan[], profile: Profile): Promise<DayPlan[]> {
  let out = plan;
  try {
    out = await prepareAnnouncements(plan, profile);
  } catch (e) {
    console.warn('Duyurular seslendirilemedi, cihaz sesi okuyacak:', e);
  }
  try {
    pruneNarration(out);
  } catch {
    // önemsiz
  }
  return out;
}

/**
 * Rotayı yapay zekâya (Convex → OpenRouter) hazırlatır. Sunucuya ulaşılamazsa,
 * anahtar tanımlı değilse ya da cevap eksikse yerel planlayıcıya düşer; kullanıcı
 * her durumda seçtiği gün sayısı kadar rota görür.
 */
async function planStops(profile: Profile): Promise<{ plan: DayPlan[]; source: 'ai' | 'local' }> {
  const area = findArea(profile.stayArea);
  // Haritadan işaretlenen tam nokta; yoksa semtin merkezi.
  const start = profile.stay ?? area;
  try {
    const client = await convexClient();
    const res = await client.action(api.routes.generate, {
      lang: profile.lang,
      days: profile.days,
      interests: profile.interests,
      areaId: area.id,
      start: { lat: start.lat, lng: start.lng },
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
    return { plan: await planner.plan(profile, POIS, start), source: 'local' };
  }
}
