import { api } from '../../convex/_generated/api';
import { findArea } from '../data/areas';
import { POIS } from '../data/pois';
import { assignDays } from '../data/readyRoutes';
import { contentLang } from '../i18n/langs';
import { convexClient } from './convexClient';
import { canFallBack, curatedWithin, discoverPlaces, nearCurated, reachFor } from './discover';
import { distance } from './geo';
import { prepareAnnouncements, prepareDiscoveredNarration, prepareNarration, pruneNarration } from './narrationAudio';
import { savePlan } from './offlineRoutes';
import { placeFood, planner, scheduleDay } from './planner';
import type { DayPlan, Poi, Profile } from './types';

/**
 * Rotayı hazırlar. Seçilen yerin 1,5 km çevresinde yeterince hazır durak varsa: önce duraklar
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
  const pois = nearCurated(start, profile.days)
    ? null
    : await discoverPlaces(profile, start, label).catch((e) => {
        // İstanbul'da internet ya da sunucu yoksa hazır duraklar hiç yoktan iyidir.
        if (!canFallBack(start)) throw e;
        console.warn('Yakında yer bulunamadı, hazır duraklar kullanılıyor:', e);
        return null;
      });
  if (pois) {
    const plan = placeFood(await planner.plan(profile, pois, start), profile.interests, pois, start);
    let voiced = plan;
    try {
      voiced = await prepareDiscoveredNarration(plan, profile);
    } catch (e) {
      console.warn('Anlatım hazırlanamadı, kısa özetler cihaz sesiyle okunacak:', e);
    }
    return { plan: await withAnnouncements(voiced, profile), source: 'ai' };
  }

  const stops = await planStops(profile);
  const plan = placeFood(stops.plan, profile.interests, POIS, start);
  const { source } = stops;
  let voiced = plan;
  try {
    voiced = await prepareNarration(plan, profile);
  } catch (e) {
    console.warn('Seslendirilmiş anlatım hazırlanamadı, cihaz sesi kullanılacak:', e);
  }
  return { plan: await withAnnouncements(voiced, profile), source };
}

/**
 * Seçilen hazır semt rotalarından plan: gün başına bir semt. Yapay zekâ gerekmez; internet yoksa da
 * çalışır (o zaman anlatımı cihaz sesi okur).
 */
export async function planReady(profile: Profile, routeIds: string[]): Promise<DayPlan[]> {
  const lang = contentLang(profile.lang);
  const byId = new Map(POIS.map((p) => [p.id, p]));
  const ready = assignDays(routeIds, profile.arrival).map((r, i): DayPlan => {
    const pois = r.stops.map((id) => byId.get(id)).filter((p): p is Poi => !!p);
    const start = { lat: pois[0].lat, lng: pois[0].lng };
    return { day: i + 1, approved: false, title: r.name[lang], summary: r.about[lang], start, stops: scheduleDay(pois, start) };
  });
  const plan = placeFood(ready, profile.interests, POIS, ready[0]?.start ?? findArea(profile.stayArea));
  let voiced = plan;
  try {
    voiced = await prepareNarration(plan, profile);
  } catch (e) {
    console.warn('Seslendirilmiş anlatım hazırlanamadı, cihaz sesi kullanılacak:', e);
  }
  return withAnnouncements(voiced, profile);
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
  // Yürüme yolları da telefona: beklenmez, plan ekranı durumu gösterir.
  savePlan(out, (d) => d.start ?? profile.stay ?? findArea(profile.stayArea)).catch(() => undefined);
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
    // Sunucu bütün hazır mekânları görür: seçilen semtten kopan rotayı kabul etme.
    const reach = reachFor(profile.days);
    if (nearCurated(start, profile.days) && plan.some((d) => d.stops.some((s) => distance(start, s.poi) > reach)))
      throw new Error('rota seçilen semtin dışına taştı');
    return { plan, source: 'ai' };
  } catch (e) {
    console.warn('Yapay zekâ rotası alınamadı, yerel planlayıcı kullanılıyor:', e);
    const close = curatedWithin(start, reachFor(profile.days));
    return { plan: await planner.plan(profile, close.length >= profile.days ? close : POIS, start), source: 'local' };
  }
}
